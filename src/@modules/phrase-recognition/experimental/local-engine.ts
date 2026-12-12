import * as tf from "@tensorflow/tfjs";
import { preprocessPhrase, type PhraseFrame } from "../preprocess.ts";
import { validateTemplateModel, type Match } from "./templates.ts";
import { cacheMeetingModel } from "./meeting-runtime.ts";
import { templateEngine } from "./template-engine.ts";
export { templateEngine } from "./template-engine.ts";
export interface LocalEngine { name: string; predict(frames: readonly PhraseFrame[]): Match; dispose(): void; }

const BANGLA_LABELS = ["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?", "আমি ভালো আছি", "শুভ অপরাহ্ণ", "অচেনা বা অসমর্থিত ইশারা"];
const LABEL_IDS = ["hello", "good_morning", "good_night", "how_are_you", "i_am_fine", "good_afternoon", "unknown"];
const FEATURE_ORDER = ["right.xyz[63]", "left.xyz[63]", "right.present", "left.present"];

type ExportContract = {
  schemaVersion: number;
  modelVersion: string;
  inputShape: number[];
  outputClasses: number;
  preprocessingVersion: string;
  featureOrder: string[];
  labelIds: Record<string, string>;
  unknownClass: number;
  broadcastUnknown: boolean;
  deployable: boolean;
  calibration?: { threshold?: number };
  modelJsonSha256: string;
  weightsBinSha256: string;
};

async function sha256(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function joinBuffers(buffers: ArrayBuffer[]) {
  const size = buffers.reduce((total, buffer) => total + buffer.byteLength, 0);
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const buffer of buffers) { joined.set(new Uint8Array(buffer), offset); offset += buffer.byteLength; }
  return joined.buffer;
}

/** Load the pinned local LSTM export only after its contract, feature order and artifact digests agree. */
export async function loadTfjsPhraseEngine(
  baseUrl = "/phrase-v2-lstm",
  options: { liveThreshold?: number; minMargin?: number } = {},
): Promise<LocalEngine> {
  const liveThreshold = options.liveThreshold ?? 0.6;
  const minMargin = options.minMargin ?? 0.15;
  if (!Number.isFinite(liveThreshold) || liveThreshold < 0 || liveThreshold > 1 ||
      !Number.isFinite(minMargin) || minMargin < 0 || minMargin > 1)
    throw new Error("Live threshold and minimum margin must be between 0 and 1");
  const base = baseUrl.replace(/\/+$/, "");
  const request = async (path: string) => {
    const response = await fetch(`${base}/${path}`, { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error(`${path} unavailable (${response.status})`);
    return response;
  };
  const [modelResponse, contractResponse, labelsResponse] = await Promise.all([
    request("model.json"), request("inference-contract.json"), request("labels.json"),
  ]);
  const [modelBytes, contract, mapping] = await Promise.all([
    modelResponse.arrayBuffer(), contractResponse.json() as Promise<ExportContract>, labelsResponse.json() as Promise<Record<string, string>>,
  ]);
  if (await sha256(modelBytes) !== contract.modelJsonSha256) throw new Error("LSTM model.json integrity mismatch");
  if (contract.schemaVersion !== 1 || contract.modelVersion !== "colab-v2-lstm" ||
      JSON.stringify(contract.inputShape) !== JSON.stringify([32, 128]) || contract.outputClasses !== 7 ||
      contract.preprocessingVersion !== "phrase-frame-index-v1" ||
      JSON.stringify(contract.featureOrder) !== JSON.stringify(FEATURE_ORDER) ||
      contract.unknownClass !== 6 || contract.broadcastUnknown !== false || contract.deployable !== false)
    throw new Error("Incompatible colab-v2-lstm inference contract");
  const ids = Object.fromEntries(LABEL_IDS.map((id, index) => [String(index), id]));
  if (JSON.stringify(mapping) !== JSON.stringify(Object.fromEntries(BANGLA_LABELS.map((label, index) => [String(index), label]))) ||
      JSON.stringify(contract.labelIds) !== JSON.stringify(ids)) throw new Error("Expected the exact seven-class Bangla phrase vocabulary");
  const threshold = contract.calibration?.threshold ?? 0.8;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error("Invalid LSTM confidence threshold");

  const modelJson = JSON.parse(new TextDecoder().decode(modelBytes));
  const groups = modelJson.weightsManifest;
  if (!Array.isArray(groups) || !groups.length) throw new Error("Model weights manifest is missing");
  const paths = groups.flatMap((group: { paths?: string[] }) => group.paths ?? []);
  if (!paths.length || paths.some((path: string) => typeof path !== "string" || path.includes("..") || path.includes("/") || path.includes("\\")))
    throw new Error("Unsafe or missing model weight shard path");
  const weightResponses = await Promise.all(paths.map((path: string) => request(path)));
  const weightBuffers = await Promise.all(weightResponses.map(response => response.arrayBuffer()));
  const weightData = joinBuffers(weightBuffers);
  if (await sha256(weightData) !== contract.weightsBinSha256) throw new Error("LSTM weights integrity mismatch");

  await tf.ready();
  const weightSpecs = groups.flatMap((group: { weights?: unknown[] }) => group.weights ?? []) as NonNullable<Parameters<typeof tf.io.fromMemory>[1]>;
  const model = await tf.loadLayersModel(tf.io.fromMemory({
    format: modelJson.format,
    generatedBy: modelJson.generatedBy,
    convertedBy: modelJson.convertedBy,
    modelTopology: modelJson.modelTopology,
    weightSpecs,
    weightData,
  }));
  try {
    const inputShape = model.inputs[0]?.shape;
    const outputShape = model.outputs[0]?.shape;
    if (JSON.stringify(inputShape) !== JSON.stringify([null, 32, 128]) || JSON.stringify(outputShape) !== JSON.stringify([null, 7]))
      throw new Error("Expected TF.js input [null,32,128] and output [null,7]");
    return {
      name: contract.modelVersion,
      predict(frames) {
        const start = performance.now();
        const values = preprocessPhrase(frames);
        const probabilities = tf.tidy(() => {
          const output = model.predict(tf.tensor3d([values.map(row => Array.from(row))], [1, 32, 128]));
          if (Array.isArray(output)) throw new Error("Expected one seven-class model output tensor");
          return Array.from(output.dataSync());
        });
        if (probabilities.length !== 7 || probabilities.some(score => !Number.isFinite(score))) throw new Error("Invalid model prediction");
        const ranked = probabilities.map((score, label) => ({ label, score, bangla: BANGLA_LABELS[label], distance: 1 - score })).sort((a, b) => b.score - a.score || a.label - b.label);
        const best = ranked[0], margin = best.score - ranked[1].score;
        const accepted = best.label !== 6 && (best.score >= threshold || (best.score >= liveThreshold && margin >= minMargin));
        const reason = best.label === 6
          ? "Unknown class"
          : best.score >= threshold
            ? `Accepted at contract threshold ${threshold.toFixed(2)}`
            : accepted
              ? `Accepted live score (${best.score.toFixed(2)}, margin ${margin.toFixed(2)})`
              : `Below live threshold (${best.score.toFixed(2)}, margin ${margin.toFixed(2)})`;
        return { label: best.label, bangla: best.bangla, confidence: best.score, distance: 1 - best.score, margin, scores: ranked, accepted, reason, latencyMs: performance.now() - start };
      },
      dispose() { model.dispose(); },
    };
  } catch (error) { model.dispose(); throw error; }
}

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
