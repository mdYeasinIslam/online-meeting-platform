import * as tf from "@tensorflow/tfjs";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { seeded } from "../temporal/config.ts";
import { saveModel, loadModel } from "../temporal/model.ts";
import { validatePhraseFeatures } from "../../src/@modules/phrase-recognition/preprocess.ts";
import { PHRASE_LABELS, PHRASE_LABEL_IDS } from "../../src/@modules/research/phrase-training/vocabulary.ts";
import { hash, sha256, privateDirectory, readJSON, validatePrepared, writeJSON, type Prepared, type Recording } from "./data.ts";
import { calibrate, metrics } from "./metrics.ts";
export type Architecture = "gru" | "lstm" | "baseline";
export interface TrainingConfig { seed: number; units: number; dropout: number; learningRate: number; batchSize: number; epochs: number; patience: number; minDelta: number; classWeights: boolean; augmentation: boolean; architectures: Architecture[]; }
export const DEFAULT_CONFIG: TrainingConfig = { seed: 42, units: 16, dropout: 0.2, learningRate: 0.001, batchSize: 8, epochs: 60, patience: 8, minDelta: 0.0001, classWeights: true, augmentation: false, architectures: ["baseline", "gru", "lstm"] };
export function checkConfig(c: TrainingConfig) {
  for (const key of ["seed", "units", "batchSize", "epochs", "patience"] as const) if (!Number.isInteger(c[key]) || c[key] < 1) throw new Error("Positive integer training settings required");
  if (c.epochs > 1000 || c.units > 64 || !Number.isFinite(c.dropout) || c.dropout < 0 || c.dropout >= 1 || !Number.isFinite(c.learningRate) || c.learningRate <= 0 || !Number.isFinite(c.minDelta) || c.minDelta < 0 || typeof c.classWeights !== "boolean" || typeof c.augmentation !== "boolean" || !c.architectures.length || new Set(c.architectures).size !== c.architectures.length || c.architectures.some(a => !["baseline", "gru", "lstm"].includes(a))) throw new Error("Invalid phrase training settings");
  return c;
}
export function buildModel(architecture: Architecture, config: TrainingConfig) {
  checkConfig(config);
  const model = tf.sequential();
  if (architecture === "baseline") model.add(tf.layers.globalAveragePooling1d({ inputShape: [32, 128] }));
  else {
    model.add(tf.layers.masking({ inputShape: [32, 128], maskValue: 0 }));
    const recurrent = { units: config.units, kernelInitializer: tf.initializers.glorotUniform({ seed: config.seed }), recurrentInitializer: tf.initializers.glorotUniform({ seed: config.seed + 1 }), biasInitializer: "zeros" as const };
    model.add(architecture === "gru" ? tf.layers.gru(recurrent) : tf.layers.lstm(recurrent));
    model.add(tf.layers.dropout({ rate: config.dropout, seed: config.seed + 2 }));
    model.add(tf.layers.dense({ units: 16, activation: "relu", kernelInitializer: tf.initializers.glorotUniform({ seed: config.seed + 3 }) }));
  }
  model.add(tf.layers.dense({ units: 7, activation: "softmax", kernelInitializer: tf.initializers.glorotUniform({ seed: config.seed + 4 }) }));
  model.compile({ optimizer: tf.train.adam(config.learningRate), loss: "categoricalCrossentropy", metrics: ["accuracy"] });
  return model;
}
export function augment(values: number[][], random: () => number) {
  // Mild monotonic time warp. No spatial normalization, flips or hand swaps.
  // Missing hand endpoints suppress interpolation, exactly as in preprocessing.
  const bend = (random() - 0.5) * 0.5;
  const result = Array.from({ length: 32 }, (_, i) => {
    const t = i / 31, position = 31 * (t + bend * t * (1 - t));
    const lo = Math.floor(position), hi = Math.min(31, Math.ceil(position)), w = position - lo;
    const row = Array<number>(128).fill(0);
    for (let hand = 0; hand < 2; hand++) if (values[lo][126 + hand] && values[hi][126 + hand]) {
      for (let j = hand * 63; j < (hand + 1) * 63; j++) row[j] = Math.fround(values[lo][j] * (1 - w) + values[hi][j] * w);
      row[126 + hand] = 1;
    }
    return row;
  });
  try { validatePhraseFeatures(result); return result; } catch { return values.map(r => [...r]); }
}
function tensorPair(rows: Recording[]) {
  return { x: tf.tensor3d(rows.map(r => r.values), [rows.length, 32, 128]), y: tf.tidy(() => tf.oneHot(tf.tensor1d(rows.map(r => r.label), "int32"), 7)) };
}
export function probabilities(model: tf.LayersModel, rows: Recording[]) {
  return tf.tidy(() => (model.predict(tf.tensor3d(rows.map(r => r.values), [rows.length, 32, 128])) as tf.Tensor).arraySync() as number[][]);
}
export async function fit(model: tf.LayersModel, train: Recording[], validation: Recording[], config: TrainingConfig) {
  const random = seeded(config.seed), history: { epoch: number; loss: number; validationLoss: number }[] = [];
  const counts = Array.from({ length: 7 }, (_, i) => train.filter(r => r.label === i).length);
  if (counts.some(n => !n)) throw new Error("Missing training class");
  const weights = Object.fromEntries(counts.map((n, i) => [i, Math.min(3, train.length / (7 * n))]));
  const val = tensorPair(validation);
  let best = Infinity, bestEpoch = 0, stale = 0, bestWeights: tf.Tensor[] = [];
  try {
    for (let epoch = 1; epoch <= config.epochs; epoch++) {
      const rows = train.flatMap(r => config.augmentation ? [r, { ...r, values: augment(r.values, random) }] : [r]);
      for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
      const pair = tensorPair(rows);
      try {
        const result = await model.fit(pair.x, pair.y, { epochs: 1, batchSize: config.batchSize, shuffle: false, verbose: 0, validationData: [val.x, val.y], ...(config.classWeights ? { classWeight: weights } : {}) });
        const loss = Number(result.history.loss[0]), validationLoss = Number(result.history.val_loss[0]);
        if (!Number.isFinite(loss) || !Number.isFinite(validationLoss)) throw new Error("Nonfinite training loss");
        history.push({ epoch, loss, validationLoss });
        if (validationLoss < best - config.minDelta) { best = validationLoss; bestEpoch = epoch; stale = 0; bestWeights.forEach(t => t.dispose()); bestWeights = model.getWeights().map(t => t.clone()); }
        else if (++stale >= config.patience) break;
      } finally { pair.x.dispose(); pair.y.dispose(); }
    }
    model.setWeights(bestWeights);
    return { history, bestEpoch, validationLoss: best, classWeights: config.classWeights ? weights : null, originalTrainCount: train.length, perEpochTrainCount: train.length * (config.augmentation ? 2 : 1) };
  } finally { val.x.dispose(); val.y.dispose(); bestWeights.forEach(t => t.dispose()); }
}
export async function trainPrepared(preparedFile: string, output: string, config: TrainingConfig, approvedHash: string) {
  const prepared = validatePrepared(await readJSON(preparedFile) as Prepared), preparedHash = hash(prepared);
  if (approvedHash !== preparedHash) throw new Error("Final training requires the explicitly approved prepared dataset SHA-256");
  checkConfig(config);
  const directory = await privateDirectory(output);
  await tf.setBackend("cpu"); await tf.ready();
  await writeJSON(path.join(directory, "prepared.json"), prepared);
  await writeJSON(path.join(directory, "run.json"), { status: "running", purpose: prepared.purpose, preparedHash, sourceManifestSha256: prepared.sourceManifestSha256, config, node: process.version, tensorflowjs: tf.version.tfjs, packageLockSha256: sha256(await readFile("package-lock.json")), backend: tf.getBackend(), nondeterminism: "Seeded CPU execution; bitwise reproducibility across platforms is not guaranteed.", warnings: prepared.warnings });
  const results: { architecture: Architecture; directory: string; fit: Awaited<ReturnType<typeof fit>> }[] = [];
  // This loop never reads test features or predictions for selection.
  for (const architecture of config.architectures) {
    const model = buildModel(architecture, config), target = path.join(directory, architecture);
    await mkdir(target, { mode: 0o700 });
    try {
      const result = await fit(model, prepared.groups.train, prepared.groups.validation, config);
      await writeJSON(path.join(target, "validation-predictions.private.json"), probabilities(model, prepared.groups.validation));
      await saveModel(model, target); await writeJSON(path.join(target, "training.json"), result);
      results.push({ architecture, directory: target, fit: result });
    } finally { model.optimizer.dispose(); model.dispose(); }
  }
  results.sort((a, b) => a.fit.validationLoss - b.fit.validationLoss || config.architectures.indexOf(a.architecture) - config.architectures.indexOf(b.architecture));
  const selected = results[0], model = await loadModel(selected.directory);
  try {
    const validationProbabilities = probabilities(model, prepared.groups.validation);
    const beforeExport = await readJSON(path.join(selected.directory, "validation-predictions.private.json")) as number[][];
    const exportDifference = Math.max(...validationProbabilities.flatMap((r, i) => r.map((n, j) => Math.abs(n - beforeExport[i][j]))));
    if (!Number.isFinite(exportDifference) || exportDifference > 1e-6) throw new Error("Trained model/export probability parity failed");
    const calibration = calibrate(prepared.groups.validation.map(r => r.label), validationProbabilities);
    // Selection and threshold are frozen on disk before reading held-out predictions.
    await writeJSON(path.join(directory, "selection.json"), { architecture: selected.architecture, calibration, criterion: "minimum best validation loss", candidates: results.map(r => ({ architecture: r.architecture, validationLoss: r.fit.validationLoss })) });
    // Exclusive marker prevents accidental reuse of this run's held-out evaluation.
    await writeFile(path.join(directory, "test-evaluated.lock"), "one held-out evaluation\n", { flag: "wx", mode: 0o600 });
    const testProbabilities = probabilities(model, prepared.groups.test);
    await writeJSON(path.join(directory, "evaluation.json"), { validation: metrics(prepared.groups.validation.map(r => r.label), validationProbabilities, calibration.threshold), test: metrics(prepared.groups.test.map(r => r.label), testProbabilities, calibration.threshold), warnings: prepared.warnings });
    await writeJSON(path.join(selected.directory, "labels.json"), PHRASE_LABELS);
    await writeJSON(path.join(selected.directory, "comparison.private.json"), { input: prepared.groups.validation.map(r => r.values), expected: beforeExport, tolerance: 1e-6 });
    await writeJSON(path.join(selected.directory, "inference-contract.json"), { schemaVersion: 1, modelVersion: path.basename(directory), inputShape: [32, 128], outputClasses: 7, preprocessingVersion: prepared.preprocessingVersion, normalization: "already processed per-recording shared geometry; no dataset normalization", featureOrder: ["left.xyz[63]", "right.xyz[63]", "left.present", "right.present"], labelIds: PHRASE_LABEL_IDS, unknownClass: 6, broadcastUnknown: false, calibration, preparedHash, deployable: false, deploymentGate: "Browser parity and continuous-video validation required; no meeting integration in this phase." });
    const reloaded = await loadModel(selected.directory);
    try {
      const second = probabilities(reloaded, prepared.groups.validation);
      const maxDifference = Math.max(...second.flatMap((r, i) => r.map((n, j) => Math.abs(n - validationProbabilities[i][j]))));
      if (maxDifference > 1e-6) throw new Error("Export reload parity failed");
      await writeJSON(path.join(directory, "parity.json"), { trainedToExport: { passed: true, maxDifference: exportDifference, tolerance: 1e-6 }, nodeReload: { passed: true, maxDifference, tolerance: 1e-6 }, browser: { status: "pending", deployable: false } });
    } finally { reloaded.dispose(); }
    await writeJSON(path.join(directory, "completed.json"), { preparedHash, architecture: selected.architecture, purpose: prepared.purpose, finalTraining: prepared.purpose === "real-recordings", deploymentApproved: false, modelSha256: sha256(await readFile(path.join(selected.directory, "model.json"))), weightsSha256: sha256(await readFile(path.join(selected.directory, "weights.bin"))) });
    return directory;
  } finally { model.dispose(); }
}
