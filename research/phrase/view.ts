import { realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { PHRASE_VOCABULARY } from "../../src/@modules/research/phrase-training/vocabulary.ts";
import { validatePhraseFeatures } from "../../src/@modules/phrase-recognition/preprocess.ts";
import { hash, privateDirectory, sha256, validatePrepared, type Prepared, type Recording } from "./data.ts";
import { readFileNoFollow } from "./authorization.ts";

export const PREPARED_V2_PATH = "dataset/exports/phrase-v3/prepared-v2/prepared.json";
export const PREPARED_V2_FREEZE_PATH = "dataset/exports/phrase-v3/prepared-v2/freeze.json";
export const APPROVED_PREPARED_V2_FREEZE_SHA256 = "9440cbfa43614df162aed35b973aa92f3a155ce6a0ce108780e9d46c8271bf43";
export const APPROVED_PREPARED_V2_BYTES_SHA256 = "6f390bbc0cce358098ca18d0094f518d9a3430e607637735fb3025290a43786d";
export const APPROVED_PREPARED_V2_CANONICAL_SHA256 = "4ea210b599ef5598ce0bb0518c68a8f36eb88f1a8bef1b7a8b84a59983385373";
export const APPROVED_SOURCE_MANIFEST_SHA256 = "c89e772bace14257efbfec421ae62521b0e62abc76e0ffee2cb42d99e1602e31";
export const APPROVED_RESOLUTION_MANIFEST_SHA256 = "58064a4faf597b00f5d49b1c5d01d67b90fddd9e6b81c61efc18891ecb540cfe";
export const APPROVED_SPLIT_MANIFEST_SHA256 = "0438fc8b4d08cc07f3393d7302adfbfb62051c97f7c3332bdca91cd6d2fa2da6";
export const APPROVED_TRAINING_CONFIG_SHA256 = "322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5";
export const APPROVED_PREPROCESSING_SOURCE_SHA256 = "010a1aad32b05b809896b34f697b842f21bc973d265fe2ece686c1e37d735f80";
export const APPROVED_HISTORICAL_TRAIN_SOURCE_SHA256 = "39f0cbd5dc3bf4dcb725956c53eade92c792218b8559b6437d3d559290579c54";
export const APPROVED_RESOLUTION_MANIFEST_PATH = "dataset/reports/phrase-v3-resolution-phase3-20261212T093358Z-02031ea2.json";
export const APPROVED_SPLIT_MANIFEST_PATH = "dataset/splits/phrase-v3-split-phase3-20261212T093358Z-02031ea2.json";
export const VIEW_KIND = "bdsl-phrase-train-validation-view-v1" as const;
export type ViewSplit = "train" | "validation";
export type ViewPlan = { sourceManifestSha256: string; validationUnit: "participant" | "participant-session"; splits: Record<ViewSplit, { participantId: string; sessionId?: string }[]> };
export type TrainValidationView = {
  schemaVersion: 1; kind: typeof VIEW_KIND; purpose: "real-recordings"; preprocessingVersion: "phrase-frame-index-v1";
  inputShape: [32, 128]; vocabulary: typeof PHRASE_VOCABULARY; sourceManifestSha256: string;
  preparedSha256: string; freezeSha256: string; trainingConfigSha256: string;
  plan: ViewPlan; groups: Record<ViewSplit, Recording[]>; coverage: Record<ViewSplit, number[]>; warnings: string[];
};
export type TrainValidationViewManifest = {
  schemaVersion: 1; kind: "bdsl-phrase-train-validation-view-manifest-v1"; viewPath: string;
  viewByteSha256: string; viewCanonicalSha256: string; partitions: Record<ViewSplit, { count: number; canonicalSha256: string }>;
  sourceFreeze: { path: string; byteSha256: string }; preparedSource: { path: string; byteSha256: string; canonicalSha256: string };
  sourceManifestSha256: string; resolutionManifest: { path: string; sha256: string }; splitManifest: { path: string; sha256: string };
  vocabularyCanonicalSha256: string; preprocessing: { version: string; inputShape: [32, 128]; featureOrder: string[]; sourceSha256: string };
  trainingConfiguration: { identity: string; canonicalSha256: string; historicalSourcePath: string; historicalSourceSha256: string; historicalSourceVerification: "preserved-from-freeze" };
  testPartitionIncluded: false; testBytesAccessedDuringGeneration: true; generatedAt: string;
};
const SPLIT_NAMES = ["train", "validation"] as const;
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const exact = (x: Record<string, unknown>, keys: string[]) => Object.keys(x).sort().join("\0") === [...keys].sort().join("\0");
const hashString = (x: unknown): x is string => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
const str = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 512;
const coverage = (rows: Recording[]) => Array.from({ length: 7 }, (_, i) => rows.filter(r => r.label === i).length);
function matches(row: Recording, selector: { participantId: string; sessionId?: string }) { return row.participantId === selector.participantId && (!selector.sessionId || selector.sessionId === row.sessionId); }

function validatePlanAndRows(view: TrainValidationView) {
  if (!view.plan || !["participant", "participant-session"].includes(view.plan.validationUnit) || !view.plan.sourceManifestSha256 || view.plan.sourceManifestSha256 !== view.sourceManifestSha256 || !view.plan.splits) throw new Error("Invalid train/validation split plan");
  const rows = [...view.groups.train, ...view.groups.validation], ids = new Set<string>(), features = new Set<string>();
  if (!view.groups.train.length || !view.groups.validation.length) throw new Error("Train and validation groups must be nonempty");
  for (const split of SPLIT_NAMES) {
    const selectors = view.plan.splits[split];
    if (!Array.isArray(selectors) || !selectors.length || selectors.some(s => !isObject(s) || typeof s.participantId !== "string" || !s.participantId || (s.sessionId !== undefined && (typeof s.sessionId !== "string" || !s.sessionId)))) throw new Error(`Invalid ${split} selectors`);
    for (const row of view.groups[split]) {
      const owner = SPLIT_NAMES.filter(s => view.plan.splits[s].some(selector => matches(row, selector)));
      if (owner.length !== 1 || owner[0] !== split) throw new Error("Train/validation split assignment mismatch");
    }
    for (const selector of selectors) if (!view.groups[split].some(r => matches(r, selector))) throw new Error(`Unused ${split} selector`);
  }
  if (view.plan.validationUnit === "participant" && view.groups.train.some(a => view.groups.validation.some(b => a.participantId === b.participantId))) throw new Error("Participant leakage across train and validation");
  if (view.plan.validationUnit === "participant-session" && view.groups.train.some(a => view.groups.validation.some(b => a.participantId === b.participantId && a.sessionId === b.sessionId))) throw new Error("Session leakage across train and validation");
  if (coverage(view.groups.train).some(n => n === 0)) throw new Error("All seven classes must occur in training");
  for (const row of rows) {
    if (!row.id || !Number.isInteger(row.label) || row.label < 0 || row.label > 6 || !row.participantId || !row.sessionId || !row.source || typeof row.source.file !== "string" || !Number.isInteger(row.source.index)) throw new Error("Invalid train/validation recording metadata");
    if (ids.has(row.id)) throw new Error("Duplicate recording ID in train/validation view"); ids.add(row.id);
    const featureHash = hash(row.values); if (features.has(featureHash)) throw new Error("Duplicate features in train/validation view"); features.add(featureHash);
    validatePhraseFeatures(row.values);
    if (row.values.some(frame => frame.some(n => Math.fround(n) !== n))) throw new Error("Train/validation features must remain float32");
  }
  for (const split of SPLIT_NAMES) if (hash(coverage(view.groups[split])) !== hash(view.coverage[split])) throw new Error(`${split} coverage metadata mismatch`);
}

export function validateTrainValidationView(value: unknown): asserts value is TrainValidationView {
  if (!isObject(value) || !exact(value, ["schemaVersion", "kind", "purpose", "preprocessingVersion", "inputShape", "vocabulary", "sourceManifestSha256", "preparedSha256", "freezeSha256", "trainingConfigSha256", "plan", "groups", "coverage", "warnings"]) || value.schemaVersion !== 1 || value.kind !== VIEW_KIND || value.purpose !== "real-recordings" || value.preprocessingVersion !== "phrase-frame-index-v1" || hash(value.inputShape) !== hash([32, 128]) || hash(value.vocabulary) !== hash(PHRASE_VOCABULARY) || value.sourceManifestSha256 !== APPROVED_SOURCE_MANIFEST_SHA256 || value.preparedSha256 !== APPROVED_PREPARED_V2_CANONICAL_SHA256 || value.freezeSha256 !== APPROVED_PREPARED_V2_FREEZE_SHA256 || value.trainingConfigSha256 !== APPROVED_TRAINING_CONFIG_SHA256 || !isObject(value.groups) || !exact(value.groups, ["train", "validation"]) || !isObject(value.coverage) || !exact(value.coverage, ["train", "validation"]) || !Array.isArray(value.warnings)) throw new Error("Incompatible train/validation view contract");
  const view = value as unknown as TrainValidationView;
  if (!isObject(view.plan) || !exact(view.plan, ["sourceManifestSha256", "validationUnit", "splits"]) || !isObject(view.groups) || !exact(view.groups, ["train", "validation"]) || !Array.isArray(view.groups.train) || !Array.isArray(view.groups.validation) || !isObject(view.coverage) || !exact(view.coverage, ["train", "validation"]) || !Array.isArray(view.coverage.train) || !Array.isArray(view.coverage.validation)) throw new Error("Invalid train/validation view structures");
  validatePlanAndRows(view);
}

function freezeManifestShape(f: any) {
  if (!isObject(f) || f.kind !== "bdsl-phrase-prepared-freeze-v1" || f.release !== "prepared-v2" || f.status !== "frozen" || !hashString(f.preparedSha256) || !hashString(f.sourceManifestSha256) || !isObject(f.recordedFiles) || !isObject(f.trainingConfiguration) || !hashString(f.trainingConfiguration.canonicalSha256) || !isObject(f.preprocessing) || !Array.isArray(f.preprocessing.featureOrder) || !isObject(f.resolutionManifest) || !isObject(f.splitManifest)) throw new Error("Invalid Prepared-v2 freeze manifest");
}

export async function createTrainValidationView(outputDirectory: string) {
  const freezeBytes = await readFileNoFollow(PREPARED_V2_FREEZE_PATH, 4 * 1024 * 1024), preparedBytes = await readFileNoFollow(PREPARED_V2_PATH);
  const freezeSha256 = sha256(freezeBytes), freeze = JSON.parse(freezeBytes.toString("utf8")); freezeManifestShape(freeze);
  if (freezeSha256 !== APPROVED_PREPARED_V2_FREEZE_SHA256) throw new Error("Prepared-v2 freeze differs from the reviewed frozen manifest");
  if (freeze.sourceManifestSha256 !== APPROVED_SOURCE_MANIFEST_SHA256 || freeze.resolutionManifest.path !== APPROVED_RESOLUTION_MANIFEST_PATH || freeze.resolutionManifest.sha256 !== APPROVED_RESOLUTION_MANIFEST_SHA256 || freeze.splitManifest.path !== APPROVED_SPLIT_MANIFEST_PATH || freeze.splitManifest.sha256 !== APPROVED_SPLIT_MANIFEST_SHA256 || freeze.trainingConfiguration.canonicalSha256 !== APPROVED_TRAINING_CONFIG_SHA256 || freeze.trainingConfiguration.sourceSha256 !== APPROVED_HISTORICAL_TRAIN_SOURCE_SHA256 || freeze.preprocessing.sha256 !== APPROVED_PREPROCESSING_SOURCE_SHA256) throw new Error("Prepared-v2 freeze provenance differs from approved identities");
  if (freeze.recordedFiles[PREPARED_V2_PATH] !== sha256(preparedBytes) || sha256(preparedBytes) !== APPROVED_PREPARED_V2_BYTES_SHA256) throw new Error("Prepared-v2 bytes do not match the frozen file hash");
  const prepared = JSON.parse(preparedBytes.toString("utf8")) as Prepared;
  if (hash(prepared) !== freeze.preparedSha256 || hash(prepared) !== APPROVED_PREPARED_V2_CANONICAL_SHA256) throw new Error("Prepared-v2 canonical identity differs from freeze");
  // This preparation-only validation reads test features and labels. The resulting view omits them.
  validatePrepared(prepared);
  // The freeze's train.ts source hash is historical provenance. Preserve it here;
  // the Phase 6 approval separately binds the current complete training-code identity.
  if (prepared.purpose !== "real-recordings" || prepared.sourceManifestSha256 !== freeze.sourceManifestSha256 || hash(prepared.vocabulary) !== freeze.vocabulary.canonicalSha256 || hash(freeze.trainingConfiguration.config) !== freeze.trainingConfiguration.canonicalSha256) throw new Error("Prepared data/configuration do not match the freeze");
  const featureOrder = ["right.xyz[63]", "left.xyz[63]", "right.present", "left.present"];
  if (hash(freeze.preprocessing.featureOrder) !== hash(featureOrder) || JSON.stringify(freeze.preprocessing.inputShape) !== "[32,128]") throw new Error("Frozen preprocessing contract mismatch");
  const view: TrainValidationView = {
    schemaVersion: 1, kind: VIEW_KIND, purpose: "real-recordings", preprocessingVersion: prepared.preprocessingVersion,
    inputShape: [32, 128], vocabulary: prepared.vocabulary, sourceManifestSha256: prepared.sourceManifestSha256,
    preparedSha256: hash(prepared), freezeSha256, trainingConfigSha256: freeze.trainingConfiguration.canonicalSha256,
    plan: { sourceManifestSha256: prepared.plan.sourceManifestSha256, validationUnit: prepared.plan.validationUnit, splits: { train: prepared.plan.splits.train, validation: prepared.plan.splits.validation } },
    groups: { train: prepared.groups.train, validation: prepared.groups.validation },
    coverage: { train: prepared.coverage.train, validation: prepared.coverage.validation }, warnings: prepared.warnings.filter(w => !w.startsWith("test ")),
  };
  validateTrainValidationView(view);
  const viewBytes = `${JSON.stringify(view, null, 2)}\n`, viewPath = path.join(path.resolve(outputDirectory), "view.json");
  const directory = await privateDirectory(outputDirectory);
  const resolutionPath = freeze.resolutionManifest.path, splitPath = freeze.splitManifest.path;
  const manifest: TrainValidationViewManifest = {
    schemaVersion: 1, kind: "bdsl-phrase-train-validation-view-manifest-v1", viewPath: path.relative(directory, viewPath),
    viewByteSha256: sha256(viewBytes), viewCanonicalSha256: hash(view),
    partitions: Object.fromEntries(SPLIT_NAMES.map(split => [split, { count: view.groups[split].length, canonicalSha256: hash(view.groups[split]) }])) as TrainValidationViewManifest["partitions"],
    sourceFreeze: { path: PREPARED_V2_FREEZE_PATH, byteSha256: freezeSha256 },
    preparedSource: { path: PREPARED_V2_PATH, byteSha256: sha256(preparedBytes), canonicalSha256: hash(prepared) },
    sourceManifestSha256: prepared.sourceManifestSha256,
    resolutionManifest: { path: freeze.resolutionManifest.path, sha256: freeze.resolutionManifest.sha256 }, splitManifest: { path: freeze.splitManifest.path, sha256: freeze.splitManifest.sha256 },
    vocabularyCanonicalSha256: hash(view.vocabulary),
    preprocessing: { version: view.preprocessingVersion, inputShape: view.inputShape, featureOrder, sourceSha256: freeze.preprocessing.sha256 },
    trainingConfiguration: { identity: freeze.trainingConfiguration.identity, canonicalSha256: freeze.trainingConfiguration.canonicalSha256, historicalSourcePath: freeze.trainingConfiguration.sourcePath, historicalSourceSha256: freeze.trainingConfiguration.sourceSha256, historicalSourceVerification: "preserved-from-freeze" },
    testPartitionIncluded: false, testBytesAccessedDuringGeneration: true, generatedAt: new Date().toISOString(),
  };
  await writeFile(viewPath, viewBytes, { flag: "wx", mode: 0o600 });
  await writeFile(path.join(directory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  return { directory, viewSha256: sha256(viewBytes), manifestSha256: sha256(`${JSON.stringify(manifest, null, 2)}\n`) };
}

export async function readTrainValidationView(directory: string, expectedManifestSha256?: string): Promise<{ view: TrainValidationView; manifest: TrainValidationViewManifest; manifestSha256: string; viewByteSha256: string }> {
  const root = path.resolve("dataset/exports/phrase-v3"), resolved = path.resolve(directory);
  if (!resolved.startsWith(root + path.sep)) throw new Error("Training view must be under the private phrase export root");
  if (await realpath(root) !== root || await realpath(resolved) !== resolved) throw new Error("Training view path must not be symlinked");
  const viewPath = path.join(resolved, "view.json"), manifestPath = path.join(resolved, "manifest.json");
  if (await realpath(viewPath) !== viewPath || await realpath(manifestPath) !== manifestPath) throw new Error("Training view files must not be symlinks");
  const [viewBytes, manifestBytes] = await Promise.all([readFileNoFollow(viewPath), readFileNoFollow(manifestPath, 4 * 1024 * 1024)]);
  if (expectedManifestSha256 && sha256(manifestBytes) !== expectedManifestSha256) throw new Error("Training view manifest hash mismatch");
  const viewText = viewBytes.toString("utf8"), view = JSON.parse(viewText); validateTrainValidationView(view);
  if (`${JSON.stringify(view, null, 2)}\n` !== viewText) throw new Error("Training view JSON is not in the generated canonical serialization");
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const expectedKeys = ["schemaVersion", "kind", "viewPath", "viewByteSha256", "viewCanonicalSha256", "partitions", "sourceFreeze", "preparedSource", "sourceManifestSha256", "resolutionManifest", "splitManifest", "vocabularyCanonicalSha256", "preprocessing", "trainingConfiguration", "testPartitionIncluded", "testBytesAccessedDuringGeneration", "generatedAt"];
  if (`${JSON.stringify(manifest, null, 2)}\n` !== manifestBytes.toString("utf8") || !isObject(manifest) || !exact(manifest, expectedKeys) || manifest.schemaVersion !== 1 || manifest.kind !== "bdsl-phrase-train-validation-view-manifest-v1" || manifest.viewPath !== "view.json" || manifest.testPartitionIncluded !== false || manifest.testBytesAccessedDuringGeneration !== true || !hashString(manifest.viewByteSha256) || !hashString(manifest.viewCanonicalSha256) || !hashString(manifest.sourceManifestSha256) || !hashString(manifest.vocabularyCanonicalSha256) || !isObject(manifest.resolutionManifest) || !exact(manifest.resolutionManifest, ["path", "sha256"]) || !isObject(manifest.splitManifest) || !exact(manifest.splitManifest, ["path", "sha256"]) || !isObject(manifest.partitions) || !exact(manifest.partitions, ["train", "validation"]) || !isObject(manifest.sourceFreeze) || !exact(manifest.sourceFreeze, ["path", "byteSha256"]) || !isObject(manifest.preparedSource) || !exact(manifest.preparedSource, ["path", "byteSha256", "canonicalSha256"]) || !isObject(manifest.preprocessing) || !isObject(manifest.trainingConfiguration) || !timestampString(manifest.generatedAt)
    || manifest.sourceFreeze.path !== PREPARED_V2_FREEZE_PATH || !hashString(manifest.sourceFreeze.byteSha256)
    || manifest.preparedSource.path !== PREPARED_V2_PATH || manifest.preparedSource.byteSha256 !== APPROVED_PREPARED_V2_BYTES_SHA256
    || !isObject(manifest.partitions.train) || !exact(manifest.partitions.train, ["count", "canonicalSha256"]) || !isObject(manifest.partitions.validation) || !exact(manifest.partitions.validation, ["count", "canonicalSha256"])
    || !isObject(manifest.preprocessing) || !exact(manifest.preprocessing, ["version", "inputShape", "featureOrder", "sourceSha256"]) || !Array.isArray(manifest.preprocessing.inputShape) || !Array.isArray(manifest.preprocessing.featureOrder) || !hashString(manifest.preprocessing.sourceSha256)
    || !isObject(manifest.trainingConfiguration) || !exact(manifest.trainingConfiguration, ["identity", "canonicalSha256", "historicalSourcePath", "historicalSourceSha256", "historicalSourceVerification"]) || manifest.trainingConfiguration.identity !== "research/phrase/train.ts DEFAULT_CONFIG" || manifest.trainingConfiguration.canonicalSha256 !== APPROVED_TRAINING_CONFIG_SHA256 || manifest.trainingConfiguration.historicalSourcePath !== "research/phrase/train.ts" || manifest.trainingConfiguration.historicalSourceSha256 !== APPROVED_HISTORICAL_TRAIN_SOURCE_SHA256 || manifest.trainingConfiguration.historicalSourceVerification !== "preserved-from-freeze") throw new Error("Invalid train/validation view manifest");
  if (manifest.viewByteSha256 !== sha256(viewBytes) || manifest.viewCanonicalSha256 !== hash(view) || manifest.trainingConfiguration.canonicalSha256 !== view.trainingConfigSha256 || manifest.sourceFreeze.byteSha256 !== view.freezeSha256 || manifest.preparedSource.canonicalSha256 !== view.preparedSha256 || manifest.sourceManifestSha256 !== view.sourceManifestSha256 || manifest.sourceManifestSha256 !== APPROVED_SOURCE_MANIFEST_SHA256 || manifest.resolutionManifest.path !== APPROVED_RESOLUTION_MANIFEST_PATH || manifest.resolutionManifest.sha256 !== APPROVED_RESOLUTION_MANIFEST_SHA256 || manifest.splitManifest.path !== APPROVED_SPLIT_MANIFEST_PATH || manifest.splitManifest.sha256 !== APPROVED_SPLIT_MANIFEST_SHA256 || manifest.vocabularyCanonicalSha256 !== hash(view.vocabulary) || manifest.preprocessing.version !== view.preprocessingVersion || manifest.preprocessing.sourceSha256 !== APPROVED_PREPROCESSING_SOURCE_SHA256 || hash(manifest.preprocessing.inputShape) !== hash(view.inputShape) || hash(manifest.preprocessing.featureOrder) !== hash(["right.xyz[63]", "left.xyz[63]", "right.present", "left.present"]) || manifest.partitions.train.count !== view.groups.train.length || manifest.partitions.validation.count !== view.groups.validation.length || manifest.partitions.train.canonicalSha256 !== hash(view.groups.train) || manifest.partitions.validation.canonicalSha256 !== hash(view.groups.validation)) throw new Error("Training view manifest does not match its view");
  return { view: view as TrainValidationView, manifest: manifest as TrainValidationViewManifest, manifestSha256: sha256(manifestBytes), viewByteSha256: sha256(viewBytes) };
}

function timestampString(value: unknown): value is string { return typeof value === "string" && Number.isFinite(Date.parse(value)) && value.endsWith("Z"); }
