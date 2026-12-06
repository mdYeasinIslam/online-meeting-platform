import * as tf from "@tensorflow/tfjs";
import { preprocessPhrase, type PhraseFrame } from "../preprocess.ts";
import { validateTemplateModel, type Match } from "./templates.ts";
import { cacheMeetingModel } from "./meeting-runtime.ts";
import { templateEngine } from "./template-engine.ts";
export { templateEngine } from "./template-engine.ts";
export interface LocalEngine { name: string; predict(frames: readonly PhraseFrame[]): Match; dispose(): void; }
export async function importLocalEngine(files: File[]): Promise<LocalEngine> {
  if (!files.length || files.reduce((n, f) => n + f.size, 0) > 25 * 1024 * 1024) throw new Error("Choose local model files, maximum 25 MiB");
  const app = files.find(f => f.name === "application-model.private.json") ?? (files.length === 1 ? files[0] : undefined);
  if (app) {
    const model = validateTemplateModel(JSON.parse(await app.text()));
    if (model.version === "phrase-v4-geometry-dtw-full109-v1") cacheMeetingModel(model);
    return templateEngine(model);
  }
  const json = files.find(f => f.name === "model.json"), contractFile = files.find(f => f.name === "inference-contract.json"), labelsFile = files.find(f => f.name === "labels.json");
  if (!json || !contractFile || !labelsFile) throw new Error("Choose application-model.private.json, OR run-v1 model.json + weights.bin + labels.json + inference-contract.json");
  const contract = JSON.parse(await contractFile.text()), mapping = JSON.parse(await labelsFile.text());
  if (contract.inputShape?.join() !== "32,128" || contract.outputClasses !== 7 || contract.preprocessingVersion !== "phrase-frame-index-v1" || contract.vocabularyVersion !== "bdsl-phrase-v3-pilot-v1" || contract.unknownClass !== 6 || contract.broadcastUnknown !== false || contract.deployable !== false) throw new Error("Incompatible evaluated model contract");
  const labels = Array.from({ length: 7 }, (_, i) => mapping[i]);
  if (JSON.stringify(labels) !== JSON.stringify(["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?", "আমি ভালো আছি", "শুভ অপরাহ্ণ", "অচেনা বা অসমর্থিত ইশারা"])) throw new Error("Seven Bangla labels required");
  await tf.ready();
  const model = await tf.loadLayersModel(tf.io.browserFiles([json, ...files.filter(f => f.name.endsWith(".bin"))]));
  try {
    if (model.inputs[0].shape.join() !== ",32,128" || model.outputs[0].shape.join() !== ",7") throw new Error("Expected seven-class [32,128] model");
    return { name: "Original evaluated run-v1 (fixed threshold 0.8)", predict(frames) {
      const start = performance.now(), values = preprocessPhrase(frames);
      const probabilities = tf.tidy(() => Array.from((model.predict(tf.tensor3d([values.map(r => Array.from(r))], [1, 32, 128])) as tf.Tensor).dataSync()));
      if (probabilities.length !== 7 || probabilities.some(p => !Number.isFinite(p))) throw new Error("Invalid model prediction");
      const ranked = probabilities.map((score, label) => ({ label, score, bangla: labels[label], distance: 1 - score })).sort((a, b) => b.score - a.score);
      const best = ranked[0], accepted = best.label !== 6 && best.score >= 0.8;
      return { label: best.label, bangla: best.bangla, confidence: best.score, distance: 1 - best.score, margin: best.score - ranked[1].score, scores: ranked, accepted, reason: best.label === 6 ? "Unknown class" : accepted ? "Accepted evaluated model score" : "Below fixed 0.8 threshold", latencyMs: performance.now() - start };
    }, dispose() { model.dispose(); } };
  } catch (error) { model.dispose(); throw error; }
}
