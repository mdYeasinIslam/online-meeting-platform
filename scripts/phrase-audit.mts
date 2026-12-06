import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { decodePhraseBundle, validatePhraseSample, type PhraseTrainingSample } from "../src/@modules/research/phrase-training/dataset.ts";
import { PHRASE_LABEL_IDS, PHRASE_LABELS } from "../src/@modules/research/phrase-training/vocabulary.ts";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const message = (error: unknown) => error instanceof Error ? error.message : String(error);
type Occurrence = { file: string; index: number; sample: PhraseTrainingSample; featureHash: string; rawHash: string };
const reference = (r: Occurrence) => ({ file: r.file, index: r.index, id: r.sample.id, participantId: r.sample.participantId, sessionId: r.sample.sessionId, label: r.sample.label, capturedAt: r.sample.capturedAt });
export async function discoverJson(root: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const name = path.join(root, entry.name);
    // Never follow symlinks into another dataset or public asset tree.
    if (entry.isDirectory()) files.push(...await discoverJson(name));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) files.push(name);
  }
  return files.sort();
}
function groups(records: Occurrence[], key: (r: Occurrence) => string) {
  const map = new Map<string, Occurrence[]>();
  for (const r of records) { const k = key(r); map.set(k, [...(map.get(k) ?? []), r]); }
  return [...map.entries()];
}
function distribution(records: Occurrence[]) {
  const count = (rows: Occurrence[]) => Array.from({ length: 7 }, (_, i) => rows.filter(r => r.sample.label === i).length);
  return {
    classes: count(records),
    participants: Object.fromEntries(groups(records, r => r.sample.participantId).map(([k, rows]) => [k, { total: rows.length, classes: count(rows) }])),
    sessions: Object.fromEntries(groups(records, r => `${r.sample.participantId}/${r.sample.sessionId}`).map(([k, rows]) => [k, { total: rows.length, classes: count(rows) }])),
  };
}
export async function auditDataset(root: string) {
  const records: Occurrence[] = [];
  const files = [], exclusions: { file: string; index?: number; id?: unknown; reason: string }[] = [];
  let originalOccurrences = 0;
  for (const filename of await discoverJson(root)) {
    const file = path.relative(root, filename), source = await readFile(filename, "utf8");
    const info = { file, sha256: hash(source), bytes: Buffer.byteLength(source), originalSamples: 0, validSamples: 0, envelopeValid: false, bundleError: null as string | null };
    files.push(info);
    try {
      const bundle = JSON.parse(source);
      if (!Array.isArray(bundle.samples)) throw new Error("Missing samples array");
      info.originalSamples = bundle.samples.length; originalOccurrences += bundle.samples.length;
      if (/synthetic|smoke|fixture/i.test(file)) throw new Error("Synthetic/test source path excluded");
      if (info.bytes > 20 * 1024 * 1024) throw new Error("Bundle exceeds collection 20 MiB limit");
      // Reuse the strict envelope validator without the browser's 100-item queue
      // or duplicate policy preventing a per-record diagnostic of this file.
      decodePhraseBundle(JSON.stringify({ ...bundle, samples: [] })); info.envelopeValid = true;
      try { decodePhraseBundle(source); } catch (error) { info.bundleError = message(error); }
      for (let index = 0; index < bundle.samples.length; index++) {
        try {
          const sample = validatePhraseSample(bundle.samples[index]);
          records.push({ file, index, sample, featureHash: hash(JSON.stringify(sample.values)), rawHash: hash(JSON.stringify(sample.frames)) });
          info.validSamples++;
        } catch (error) { exclusions.push({ file, index, id: bundle.samples[index]?.id, reason: message(error) }); }
      }
    } catch (error) { exclusions.push({ file, reason: message(error) }); }
  }
  const duplicateIds = groups(records, r => r.sample.id).filter(([, rows]) => rows.length > 1).map(([id, rows]) => ({ id, occurrences: rows.map(reference) }));
  const duplicateFeatures = groups(records, r => r.featureHash).filter(([, rows]) => rows.length > 1).map(([sha256, rows]) => ({ sha256, occurrences: rows.map(reference) }));
  // Connect by UUID, normalized features OR identical raw frames; quarantine the
  // entire connected component if any source disagrees about identity/label.
  const parent = records.map((_, i) => i);
  const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (const key of [(r: Occurrence) => r.sample.id, (r: Occurrence) => r.featureHash, (r: Occurrence) => r.rawHash]) {
    const seen = new Map<string, number>();
    records.forEach((r, i) => { const previous = seen.get(key(r)); if (previous !== undefined) parent[find(i)] = find(previous); else seen.set(key(r), i); });
  }
  const components = new Map<number, Occurrence[]>();
  records.forEach((r, i) => { const k = find(i); components.set(k, [...(components.get(k) ?? []), r]); });
  const conflicts = [], candidates: Occurrence[] = [], duplicatesRemoved = [];
  for (const rows of components.values()) {
    const fields: string[] = (["participantId", "sessionId", "label", "capturedAt"] as const).filter(key => new Set(rows.map(r => r.sample[key])).size > 1);
    if (new Set(rows.map(r => r.featureHash)).size > 1) fields.push("inconsistentFeatures");
    if (fields.length) conflicts.push({ reasons: [...new Set(fields)], occurrences: rows.map(reference) });
    else { candidates.push(rows[0]); duplicatesRemoved.push(...rows.slice(1).map(reference)); }
  }
  const metrics = (key: "effectiveFps" | "missingRatio" | "maxGapMs") => {
    const values = records.map(r => r.sample.quality[key]);
    return values.length ? { min: Math.min(...values), max: Math.max(...values), mean: values.reduce((a, b) => a + b, 0) / values.length } : null;
  };
  const uniqueFeatures = groups(records, r => r.featureHash);
  return {
    status: conflicts.length || exclusions.length || !records.length ? "blocked" : "audited-awaiting-approval",
    frozen: false, trainingStarted: false, root: path.resolve(root),
    contract: { schemaVersion: 1, preprocessingVersion: "phrase-frame-index-v1", inputShape: [32, 128], featureField: "values", labelIds: PHRASE_LABEL_IDS, labels: PHRASE_LABELS },
    sourceManifestSha256: hash(JSON.stringify(files.map(f => [f.file, f.sha256]))),
    files, counts: { originalOccurrences, individuallyValidOccurrences: records.length, uniqueIds: new Set(records.map(r => r.sample.id)).size, uniqueFeatureSequences: uniqueFeatures.length, conflictComponents: conflicts.length, quarantinedOccurrences: conflicts.flatMap(c => c.occurrences).length, unambiguousCandidateRecordings: candidates.length, duplicateOccurrencesRemoved: duplicatesRemoved.length },
    // Class totals may be reported without choosing a signer, only where every
    // occurrence of that feature sequence agrees on its class.
    uniqueFeatureClassCounts: Array.from({ length: 7 }, (_, label) => uniqueFeatures.filter(([, rows]) => rows.every(r => r.sample.label === label)).length),
    distributions: { originalValidOccurrences: distribution(records), unambiguousCandidates: distribution(candidates) },
    quality: { statuses: Object.fromEntries(groups(records, r => r.sample.quality.status).map(([k, rows]) => [k, rows.length])), effectiveFps: metrics("effectiveFps"), missingRatio: metrics("missingRatio"), maxGapMs: metrics("maxGapMs"), warnings: records.filter(r => r.sample.quality.status === "warning").map(r => ({ ...reference(r), reasons: r.sample.quality.reasons })) },
    exclusions, duplicateIds, duplicateFeatures, duplicateOccurrencesRemoved: duplicatesRemoved, conflicts,
    limitations: ["No signer identity inferred from filenames; conflicts require explicit confirmation.", "Exact hashes do not prove absence of near-duplicate or augmented recordings.", "Schema validation cannot establish signing correctness or real-world consent authenticity.", "Candidate counts are not a frozen training set; no tensors, splits or model are exported.", "Session IDs are scoped to participant; S001 used by different signers is not alone a conflict."],
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = process.argv[2] ?? "dataset/phrase-training";
  const output = path.resolve(process.argv[3] ?? "dataset/reports/phrase-v3-audit.json");
  const allowed = path.resolve("dataset/reports");
  if (!output.startsWith(allowed + path.sep)) throw new Error("Audit reports must stay in private dataset/reports");
  const report = await auditDataset(root);
  await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
  await writeFile(output, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  console.info(JSON.stringify({ status: report.status, counts: report.counts, output }, null, 2));
  if (report.status === "blocked") process.exitCode = 2;
}
