// Post-selection reporting only. Never fits a model or changes selection/calibration.
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as tf from "@tensorflow/tfjs";
import { loadModel } from "../temporal/model.ts";
import { readJSON, writeJSON } from "./data.ts";
import { metrics } from "./metrics.ts";
import { probabilities } from "./train.ts";
import { readTrainValidationView } from "./view.ts";

export function latencySummary(times: number[]) {
  if (!times.length || times.some(t => !Number.isFinite(t) || t < 0)) throw new Error("Invalid timings");
  const sorted = [...times].sort((a, b) => a - b);
  return { iterations: times.length, meanMs: times.reduce((a, b) => a + b, 0) / times.length, medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1], minMs: sorted[0], maxMs: sorted[sorted.length - 1] };
}
type History = { epoch: number; loss: number; validationLoss: number }[];
function lossFigure(histories: { architecture: string; bestEpoch: number; history: History }[]) {
  // Same repo-native SVG approach as research/temporal/figures.ts; no new dependency.
  const panels = histories.map((h, index) => {
    const top = 50 + index * 270, max = Math.max(1, ...h.history.flatMap(r => [r.loss, r.validationLoss]));
    const points = (key: "loss" | "validationLoss") => h.history.map((r, i) => `${70 + i * 760 / Math.max(1, h.history.length - 1)},${top + 200 - r[key] * 180 / max}`).join(" ");
    return `<text x="30" y="${top}">${h.architecture}: weighted train loss (blue), validation loss (orange); best epoch ${h.bestEpoch}</text><path d="M70 ${top + 15}V${top + 200}H830" fill="none" stroke="#777"/><polyline points="${points("loss")}" fill="none" stroke="#005faf" stroke-width="2"/><polyline points="${points("validationLoss")}" fill="none" stroke="#c75a00" stroke-width="2"/><text x="70" y="${top + 225}">epoch 1</text><text x="720" y="${top + 225}">epoch ${h.history.length}</text><text x="10" y="${top + 25}">${max.toFixed(3)}</text><text x="40" y="${top + 200}">0</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${80 + 270 * histories.length}" role="img"><rect width="100%" height="100%" fill="white"/><g font-family="sans-serif" font-size="13" fill="#182030"><text x="30" y="25">Frozen Phase 3 experiment — actual recorded epoch losses; validation selects checkpoint</text>${panels}</g></svg>`;
}
export async function reportRun(directory: string) {
  const resolved = path.resolve(directory);
  if (!resolved.startsWith(path.resolve("dataset/exports/phrase-v3") + path.sep) || resolved === path.resolve("dataset/exports/phrase-v3/run-v1") || resolved.startsWith(path.resolve("dataset/exports/phrase-v3/run-v1") + path.sep)) throw new Error("Training/validation reporting is restricted to new private phrase runs");
  const completed = await readJSON(path.join(directory, "completed.json"));
  const selection = await readJSON(path.join(directory, "selection.json"));
  const run = await readJSON(path.join(directory, "run.json"));
  const { view } = await readTrainValidationView(run.viewDirectory, run.viewManifestSha256);
  if (view.preparedSha256 !== completed.preparedHash || run.purpose !== "real-recordings" || completed.testEvaluated !== false) throw new Error("Run/view training identity mismatch");
  if (selection.architecture !== completed.architecture || selection.candidates[0].architecture !== completed.architecture || !selection.candidates.every((c: { validationLoss: number }) => c.validationLoss >= selection.candidates[0].validationLoss)) throw new Error("Selection is not validation-first");
  const threshold = selection.calibration.threshold;
  await tf.setBackend("cpu"); await tf.ready();
  const candidates = [], histories = [];
  let performanceReport;
  for (const architecture of run.config.architectures as string[]) {
    const target = path.join(directory, architecture), model = await loadModel(target);
    try {
      const training = await readJSON(path.join(target, "training.json")) as { history: History; bestEpoch: number; validationLoss: number };
      const trainOutput = probabilities(model, view.groups.train), validationOutput = probabilities(model, view.groups.validation);
      const train = metrics(view.groups.train.map(r => r.label), trainOutput, threshold), validation = metrics(view.groups.validation.map(r => r.label), validationOutput, threshold);
      candidates.push({ architecture, selected: architecture === selection.architecture, bestEpoch: training.bestEpoch, epochsRun: training.history.length, parameters: model.countParams(), modelJsonBytes: (await stat(path.join(target, "model.json"))).size, weightsBytes: (await stat(path.join(target, "weights.bin"))).size, selectionValidationLoss: training.validationLoss, train, validation });
      histories.push({ architecture, ...training });
      if (architecture === selection.architecture) {
        const tensor = tf.tensor3d([view.groups.validation[0].values], [1, 32, 128]);
        const single = () => tf.tidy(() => (model.predict(tensor) as tf.Tensor).dataSync());
        try {
          for (let i = 0; i < 10; i++) single();
          const tensorsBefore = tf.memory().numTensors, times = [];
          for (let i = 0; i < 100; i++) { const start = performance.now(); single(); times.push(performance.now() - start); }
          performanceReport = { node: process.version, tensorflowjs: tf.version.tfjs, backend: tf.getBackend(), scope: "batch=1, one preprocessed 32x128 validation window; warm model; synchronous readback; excludes capture, MediaPipe, preprocessing, segmentation and network", warmups: 10, ...latencySummary(times), tensorCountBefore: tensorsBefore, tensorCountAfter: tf.memory().numTensors };
        } finally { tensor.dispose(); }
      }
    } finally { model.dispose(); }
  }
  const report = { preparedSha256: completed.preparedHash, selection, candidates, performance: performanceReport, metricScope: "Training and validation metrics only. Epoch train loss is class-weighted and includes dropout. Accuracy histories were not retained by the trainer; no epoch accuracy curve is reconstructed.", testEvaluation: "Not accessed or reported by this Phase 6 report.", warnings: view.warnings };
  await writeJSON(path.join(directory, "analysis.json"), report);
  await writeFile(path.join(directory, "loss-curves.svg"), lossFigure(histories), { mode: 0o600 });
  await writeFile(path.join(directory, "epoch-losses.csv"), "architecture,epoch,weighted_training_loss,validation_loss\n" + histories.flatMap(h => h.history.map(r => [h.architecture, r.epoch, r.loss, r.validationLoss].join(","))).join("\n") + "\n", { mode: 0o600 });
  return report;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  reportRun(process.argv[2] ?? "dataset/exports/phrase-v3/run-v1").then(r => console.info(JSON.stringify(r, null, 2))).catch(e => { console.error(e); process.exitCode = 1; });
}
