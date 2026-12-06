import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { auditDataset } from "../../scripts/phrase-audit.mts";
import { validatePhraseSample } from "../../src/@modules/research/phrase-training/dataset.ts";
import { PHRASE_VOCABULARY } from "../../src/@modules/research/phrase-training/vocabulary.ts";
import { validatePhraseFeatures } from "../../src/@modules/phrase-recognition/preprocess.ts";

export const sha256 = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
export const hash = (value: unknown) => sha256(JSON.stringify(value));
export const readJSON = async (file: string) => JSON.parse(await readFile(file, "utf8"));
export const writeJSON = async (file: string, value: unknown) => writeFile(file, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
export const SPLITS = ["train", "validation", "test"] as const;
export type Split = typeof SPLITS[number];
export interface Recording { id: string; participantId: string; sessionId: string; label: number; values: number[][]; source: { file: string; index: number }; }
export interface Resolution { sourceManifestSha256: string; confirmedBy: string; choices: { id: string; keepFile: string }[]; }
export interface Plan { sourceManifestSha256: string; validationUnit: "participant" | "participant-session"; splits: Record<Split, { participantId: string; sessionId?: string }[]>; }
export interface Prepared { schemaVersion: 1; kind: "bdsl-phrase-prepared-v1"; purpose: "real-recordings" | "synthetic-smoke"; preprocessingVersion: "phrase-frame-index-v1"; inputShape: [32, 128]; vocabulary: typeof PHRASE_VOCABULARY; sourceManifestSha256: string; resolution: Resolution | null; plan: Plan; groups: Record<Split, Recording[]>; coverage: Record<Split, number[]>; warnings: string[]; }
export const coverage = (rows: Recording[]) => Array.from({ length: 7 }, (_, i) => rows.filter(s => s.label === i).length);

export async function privateDirectory(directory: string) {
  const allowed = path.resolve("dataset/exports/phrase-v3");
  const target = path.resolve(directory);
  if (!target.startsWith(allowed + path.sep)) throw new Error("Outputs must be versioned directories under private dataset/exports/phrase-v3/");
  await mkdir(allowed, { recursive: true, mode: 0o700 });
  // Refuse symlinked parents before creating/writing any private artifact.
  if (await realpath(allowed) !== allowed) throw new Error("Private output root must not be symlinked");
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  if (await realpath(path.dirname(target)) !== path.dirname(target)) throw new Error("Private output parent must not be symlinked");
  await mkdir(target, { mode: 0o700 }); // Exclusive creation: never overwrite an earlier run.
  return target;
}

export function splitRecordings(rows: Recording[], plan: Plan) {
  if (!["participant", "participant-session"].includes(plan.validationUnit)) throw new Error("Explicit validation grouping policy required");
  const groups = Object.fromEntries(SPLITS.map(s => [s, []])) as unknown as Record<Split, Recording[]>;
  for (const split of SPLITS) {
    if (!Array.isArray(plan.splits?.[split]) || !plan.splits[split].length) throw new Error(`Empty ${split} selectors`);
    for (const selector of plan.splits[split]) {
      if (!selector.participantId || !rows.some(r => r.participantId === selector.participantId && (!selector.sessionId || r.sessionId === selector.sessionId))) throw new Error(`Selector matches no recording: ${split}`);
    }
  }
  for (const row of rows) {
    const matches = SPLITS.filter(s => plan.splits[s].some(g => row.participantId === g.participantId && (!g.sessionId || row.sessionId === g.sessionId)));
    if (matches.length !== 1) throw new Error(`Recording must occur in exactly one split: ${row.id}`);
    groups[matches[0]].push(row);
  }
  if (SPLITS.some(s => !groups[s].length)) throw new Error("All three splits must be nonempty");
  for (const a of SPLITS) for (const b of SPLITS) if (a !== b) {
    const overlap = groups[a].some(x => groups[b].some(y => x.participantId === y.participantId && (a === "test" || b === "test" || plan.validationUnit === "participant" || x.sessionId === y.sessionId)));
    if (overlap) throw new Error("Signer/session leakage across splits");
  }
  if (coverage(groups.train).some(n => !n)) throw new Error("Seven-class training requires every class in TRAIN; unknown cannot be borrowed from held-out data");
  return groups;
}

export async function prepareData(root: string, plan: Plan, resolution: Resolution | null): Promise<Prepared> {
  const audit = await auditDataset(root);
  if (audit.exclusions.length || !audit.counts.individuallyValidOccurrences) throw new Error("Resolve audit exclusions or empty dataset before preparation");
  if (plan.sourceManifestSha256 !== audit.sourceManifestSha256) throw new Error("Split plan source hash is stale");
  if (audit.conflicts.length && (!resolution || resolution.sourceManifestSha256 !== audit.sourceManifestSha256 || !resolution.confirmedBy?.trim())) throw new Error("Unresolved identity conflicts: explicit source-hash-bound confirmation required");
  const selections = new Map<string, string>();
  for (const choice of resolution?.choices ?? []) {
    if (selections.has(choice.id)) throw new Error("Repeated resolution choice");
    selections.set(choice.id, choice.keepFile);
  }
  const conflicted = new Set<string>(), selected = new Set<string>();
  for (const conflict of audit.conflicts) {
    if (conflict.reasons.some(r => r !== "participantId")) throw new Error("Only explicit signer attribution can be resolved by this manifest; label/session/content conflicts require separate review");
    if (new Set(conflict.occurrences.map(o => o.id)).size !== 1) throw new Error("Cross-ID identity conflict requires separate review");
    const id = conflict.occurrences[0].id, keep = selections.get(id);
    const match = conflict.occurrences.filter(o => o.file === keep);
    if (match.length !== 1) throw new Error(`Missing or ambiguous confirmed source for ${id}`);
    for (const o of conflict.occurrences) conflicted.add(`${o.file}:${o.index}`);
    selected.add(`${match[0].file}:${match[0].index}`);
  }
  if (selections.size !== audit.conflicts.length) throw new Error("Resolution must cover exactly the conflicting IDs");
  const rows: Recording[] = [], ids = new Set<string>(), features = new Set<string>(), raw = new Set<string>();
  for (const f of audit.files) {
    const source = await readFile(path.join(root, f.file), "utf8");
    if (createHash("sha256").update(source).digest("hex") !== f.sha256) throw new Error("Source changed during preparation");
    const bundle = JSON.parse(source);
    for (let index = 0; index < bundle.samples.length; index++) {
      const key = `${f.file}:${index}`;
      if (conflicted.has(key) && !selected.has(key)) continue;
      const s = validatePhraseSample(bundle.samples[index]);
      const fingerprint = hash(s.values), rawHash = hash(s.frames);
      if (ids.has(s.id) || features.has(fingerprint) || raw.has(rawHash)) continue;
      ids.add(s.id); features.add(fingerprint); raw.add(rawHash);
      rows.push({ id: s.id, participantId: s.participantId, sessionId: s.sessionId, label: s.label, values: s.values, source: { file: f.file, index } });
    }
  }
  const groups = splitRecordings(rows, plan);
  const warnings = ["Only three signers; confidence intervals and generalization evidence are limited.", "Exact duplicate removal does not establish absence of near duplicates; human review remains required."];
  for (const split of SPLITS) if (coverage(groups[split]).some(n => !n)) warnings.push(`${split} lacks classes; unavailable per-class/rejection metrics must remain null.`);
  if (plan.validationUnit === "participant-session") warnings.push("Validation is session-separated, not necessarily signer-separated; test remains signer-disjoint.");
  return { schemaVersion: 1, kind: "bdsl-phrase-prepared-v1", purpose: "real-recordings", preprocessingVersion: "phrase-frame-index-v1", inputShape: [32, 128], vocabulary: PHRASE_VOCABULARY, sourceManifestSha256: audit.sourceManifestSha256, resolution, plan, groups, coverage: Object.fromEntries(SPLITS.map(s => [s, coverage(groups[s])])) as Record<Split, number[]>, warnings };
}

export function validatePrepared(p: Prepared) {
  if (p.kind !== "bdsl-phrase-prepared-v1" || !["real-recordings", "synthetic-smoke"].includes(p.purpose) || p.schemaVersion !== 1 || p.preprocessingVersion !== "phrase-frame-index-v1" || JSON.stringify(p.inputShape) !== "[32,128]" || hash(p.vocabulary) !== hash(PHRASE_VOCABULARY) || p.plan.sourceManifestSha256 !== p.sourceManifestSha256) throw new Error("Incompatible prepared phrase contract");
  const rows = SPLITS.flatMap(s => p.groups[s]);
  if (new Set(rows.map(r => r.id)).size !== rows.length || new Set(rows.map(r => hash(r.values))).size !== rows.length) throw new Error("Duplicate prepared recordings");
  for (const r of rows) {
    if (!r.id || !Number.isInteger(r.label) || r.label < 0 || r.label > 6) throw new Error("Invalid prepared recording");
    validatePhraseFeatures(r.values);
    if (r.values.some(row => row.some(n => Math.fround(n) !== n))) throw new Error("Prepared features must remain float32");
  }
  const expected = splitRecordings(rows, p.plan);
  for (const s of SPLITS) {
    if (hash(expected[s].map(r => r.id).sort()) !== hash(p.groups[s].map(r => r.id).sort())) throw new Error("Prepared split assignment changed");
    if (hash(coverage(p.groups[s])) !== hash(p.coverage[s])) throw new Error("Prepared class coverage metadata changed");
  }
  return p;
}
