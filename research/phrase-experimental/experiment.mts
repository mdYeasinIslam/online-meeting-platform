import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { hash, sha256, validatePrepared, writeJSON, type Prepared } from "../phrase/data.ts";
import { features, GEOMETRY_VERSION, palmSize, type Representation } from "../../src/@modules/phrase-recognition/experimental/features.ts";
import { decide, predictTemplates, sequenceDistance, validateTemplateModel, type Method, type TemplateModel } from "../../src/@modules/phrase-recognition/experimental/templates.ts";
import { validatePhraseSample } from "../../src/@modules/research/phrase-training/dataset.ts";
import type { PhraseFrame } from "../../src/@modules/phrase-recognition/preprocess.ts";

const output = process.argv[2] ?? "dataset/exports/phrase-v4/experiment-v1";
if (!path.resolve(output).startsWith(path.resolve("dataset/exports/phrase-v4") + path.sep)) throw new Error("Private versioned output required");
const base = "dataset/exports/phrase-v3/prepared-v1";
const read = async (name: string) => JSON.parse(await readFile(name, "utf8"));
async function inventory(directory: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const e of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, e.name);
    if (e.isDirectory()) Object.assign(result, await inventory(file));
    else if (e.isFile()) result[file] = sha256(await readFile(file));
  }
  return result;
}
function summary(predictions: { truth: number; label: number; accepted: boolean }[]) {
  const confusion = Array.from({ length: 7 }, () => Array<number>(7).fill(0));
  let supported = 0, correctAccepted = 0, wrongAccepted = 0, rejected = 0, unknown = 0, unknownAccepted = 0;
  for (const p of predictions) { confusion[p.truth][p.label]++; if (p.truth === 6) { unknown++; if (p.accepted) unknownAccepted++; } else { supported++; if (!p.accepted) rejected++; else if (p.label === p.truth) correctAccepted++; else wrongAccepted++; } }
  const perClass = confusion.map((r, label) => { const support = r.reduce((a, b) => a + b, 0), predicted = confusion.reduce((a, row) => a + row[label], 0), tp = r[label]; return { label, support, precision: predicted ? tp / predicted : null, recall: support ? tp / support : null, f1: support ? 2 * tp / (support + predicted) : null }; });
  const present = perClass.filter(p => p.support);
  const macro = Object.fromEntries((["precision", "recall", "f1"] as const).map(k => [k, present.reduce((a, p) => a + (p[k] ?? 0), 0) / present.length]));
  return { samples: predictions.length, accuracy: predictions.filter(p => p.label === p.truth).length / predictions.length, macro, perClass, confusion, supported, correctAccepted, wrongAccepted, rejected, correctCoverage: supported ? correctAccepted / supported : null, wrongCaptionRate: supported ? wrongAccepted / supported : null, rejectionRate: supported ? rejected / supported : null, unknownSupport: unknown, unknownAccepted, unknownFalseAcceptRate: unknown ? unknownAccepted / unknown : null, utility: (supported ? (correctAccepted - 3 * wrongAccepted) / supported : 0) - (unknown ? 3 * unknownAccepted / unknown : 0) };
}
await mkdir(output, { recursive: false, mode: 0o700 }).catch(async e => {
  if (e.code !== "ENOENT") throw e;
  await mkdir(path.dirname(output), { recursive: true, mode: 0o700 }); await mkdir(output, { mode: 0o700 });
});
const originalInventory = { ...await inventory("dataset/exports/phrase-v3/run-v1"), ...await inventory(base) };
await writeJSON(output + "/preserved-phase3.json", originalInventory);
const freeze = await read(base + "/freeze.json"), prepared = validatePrepared(await read(base + "/prepared.json") as Prepared);
assert.equal(hash(prepared), freeze.preparedSha256);
const sources = await read(base + "/source-manifest.json");
const bundles = new Map();
for (const f of sources.files) { const raw = await readFile("dataset/phrase-training/" + f.file); assert.equal(sha256(raw), f.sha256); bundles.set(f.file, JSON.parse(raw.toString())); }
const rows = Object.values(prepared.groups).flat().map(r => {
  const sample = validatePhraseSample(bundles.get(r.source.file).samples[r.source.index]);
  assert.equal(hash(sample.values), hash(r.values));
  return { ...r, frames: sample.frames, durationMs: sample.durationMs };
});
assert.equal(rows.length, 109);
const configs: { name: string; representation: Representation; method: Method }[] = [
  { name: "original-dtw", representation: "phrase-frame-index-v1", method: "dtw" },
  { name: "geometry-aligned-knn", representation: GEOMETRY_VERSION, method: "aligned" },
  { name: "geometry-dtw", representation: GEOMETRY_VERSION, method: "dtw" },
];
await writeJSON(output + "/predeclared.json", { purpose: "EXPLORATORY DEVELOPMENT: P003 results already observed; no independent test", candidates: configs, radiusRule: "95th percentile within-training same-class LOO nearest distance * 1.25, floor .005", margin: 0.06, selection: "maximum mean cross-signer fold utility: correct coverage - 3*wrong caption rate - 3*unknown false accept rate; tie macro F1", augmentation: false, rationale: "Only 109 recordings; nearest templates have no recurrent optimization burden and DTW permits monotonic speed variation. Compare original features, separate geometry/motion features and aligned-distance baseline.", sourceManifest: sources, preparedSha256: hash(prepared) });
const labels = prepared.vocabulary.labels.map(l => l.bangla), results = [];
for (const config of configs) {
  console.info("Evaluating", config.name);
  const values = rows.map(r => features(r.frames, config.representation));
  const matrix = rows.map(() => Array<number>(rows.length).fill(0));
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < i; j++) matrix[i][j] = matrix[j][i] = sequenceDistance(values[i], values[j], config.representation, config.method);
  const fit = (train: number[]) => {
    const radii = Array.from({ length: 7 }, (_, label) => {
      const members = train.filter(i => rows[i].label === label);
      const distances = members.map(i => Math.min(...members.filter(j => j !== i).map(j => matrix[i][j]))).filter(Number.isFinite).sort((a, b) => a - b);
      return Math.max(0.005, distances[Math.max(0, Math.ceil(distances.length * 0.95) - 1)] * 1.25 || 0.005);
    });
    return { radii, margin: 0.06, labels };
  };
  const protocols = [];
  for (const protocol of ["cross-signer", "cross-session"] as const) {
    const key = (r: typeof rows[number]) => protocol === "cross-signer" ? r.participantId : r.participantId + "/" + r.sessionId;
    const folds = [];
    for (const group of [...new Set(rows.map(key))].sort()) {
      const train = rows.flatMap((r, i) => key(r) !== group ? [i] : []), query = rows.flatMap((r, i) => key(r) === group ? [i] : []);
      const gate = fit(train);
      const predictions = query.map(i => {
        const distances = Array.from({ length: 7 }, (_, label) => Math.min(...train.filter(j => rows[j].label === label).map(j => matrix[i][j])));
        const match = decide(distances, gate);
        return { id: rows[i].id, truth: rows[i].label, label: match.label, accepted: match.accepted, reason: match.reason, distance: match.distance, margin: match.margin };
      });
      folds.push({ heldOut: group, trainCount: train.length, trainingClasses: [...new Set(train.map(i => rows[i].label))].sort(), unknownTrainingCount: train.filter(i => rows[i].label === 6).length, radii: gate.radii, metrics: summary(predictions), predictions });
    }
    protocols.push({ protocol, aggregate: summary(folds.flatMap(f => f.predictions)), meanFoldUtility: folds.reduce((a, f) => a + f.metrics.utility, 0) / folds.length, folds });
  }
  const all = rows.map((_, i) => i), gate = fit(all);
  const model: TemplateModel = { kind: "bdsl-private-template-v1", version: "phrase-v4-" + config.name + "-full109-v1", representation: config.representation, method: config.method, vocabularyVersion: "bdsl-phrase-v3-pilot-v1", templates: rows.map((r, i) => ({ id: r.id, label: r.label, values: values[i] })), ...gate, deployable: false, evaluation: "EXPLORATORY full-data application model; no independent holdout remains. Training resubstitution is not live accuracy." };
  validateTemplateModel(model);
  await writeJSON(output + "/" + config.name + ".private.json", model);
  results.push({ ...config, protocols, selectionUtility: protocols[0].meanFoldUtility, modelFile: config.name + ".private.json", fullData: { realRecordings: rows.length, perClass: Array.from({ length: 7 }, (_, l) => rows.filter(r => r.label === l).length), fittedTemplateCount: model.templates.length, radii: model.radii, resubstitution: summary(rows.map((r, i) => ({ truth: r.label, ...predictTemplates(values[i], model) }))) } });
}
results.sort((a, b) => b.selectionUtility - a.selectionUtility || b.protocols[0].aggregate.macro.f1 - a.protocols[0].aggregate.macro.f1);
const selected = results[0];
const stats = rows.map(r => {
  const palms = r.frames.map(palmSize).filter(Boolean), present = r.frames.filter(f => f.hands.some(Boolean)).length;
  const oneHand = r.frames.filter(f => Boolean(f.hands[0]) !== Boolean(f.hands[1])).length;
  const transitions = r.frames.reduce((n, f, i) => n + (i && f.hands.map(Boolean).join() !== r.frames[i - 1].hands.map(Boolean).join() ? 1 : 0), 0);
  return { id: r.id, label: r.label, participantId: r.participantId, sessionId: r.sessionId, durationMs: r.durationMs, rawFrames: r.frames.length, oneHandRatio: oneHand / r.frames.length, missingRatio: 1 - present / r.frames.length, presenceTransitions: transitions, medianPalm: [...palms].sort((a, b) => a - b)[Math.floor(palms.length / 2)] };
});
await writeJSON(output + "/development-results.private.json", { purpose: "EXPLORATORY; previous test signer reused for development", selected: selected.name, selectionRule: "Predeclared cross-signer utility, tie macro F1", candidates: results, rawSequenceStatistics: stats });
await writeFile(output + "/application-model.private.json", JSON.stringify(await read(output + "/" + selected.modelFile)) + "\n", { flag: "wx", mode: 0o600 });
const selectedModel = validateTemplateModel(await read(output + "/application-model.private.json"));
await writeJSON(output + "/parity-fixtures.private.json", { model: "application-model.private.json", fixtures: rows.slice(0, 8).map(r => ({ frames: r.frames, expectedFeatures: features(r.frames, selected.representation), expected: predictTemplates(features(r.frames, selected.representation), selectedModel) })) });
for (const [file, expected] of Object.entries(originalInventory)) assert.equal(sha256(await readFile(file)), expected, "Phase 3 artifact changed");
console.info(JSON.stringify({ selected: selected.name, exploratory: true, candidates: results.map(r => ({ name: r.name, utility: r.selectionUtility, crossSigner: r.protocols[0].aggregate, crossSession: r.protocols[1].aggregate })), output }, null, 2));
