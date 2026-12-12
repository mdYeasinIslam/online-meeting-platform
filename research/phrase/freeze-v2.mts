import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { auditDataset } from "../../scripts/phrase-audit.mts";
import { PHRASE_VOCABULARY } from "../../src/@modules/research/phrase-training/vocabulary.ts";
import { validatePhraseFeatures } from "../../src/@modules/phrase-recognition/preprocess.ts";
import { DEFAULT_CONFIG } from "./train.ts";
import { hash, sha256, validatePrepared, type Prepared } from "./data.ts";

const APPROVED = {
  preparedFileSha256: "6f390bbc0cce358098ca18d0094f518d9a3430e607637735fb3025290a43786d",
  preparedSha256: "4ea210b599ef5598ce0bb0518c68a8f36eb88f1a8bef1b7a8b84a59983385373",
  preparedManifestSha256: "3513f79700901061a75b8bb5657734cd905aae76c06c7a5df1620440ee365e76",
  sourceManifestSha256: "c89e772bace14257efbfec421ae62521b0e62abc76e0ffee2cb42d99e1602e31",
  resolutionSha256: "58064a4faf597b00f5d49b1c5d01d67b90fddd9e6b81c61efc18891ecb540cfe",
  splitSha256: "0438fc8b4d08cc07f3393d7302adfbfb62051c97f7c3332bdca91cd6d2fa2da6",
} as const;

const ROOT = process.cwd();
const PREPARED = "dataset/exports/phrase-v3/prepared-v2/prepared.json";
const PREPARED_MANIFEST = "dataset/exports/phrase-v3/prepared-v2/manifest.json";
const OUTPUT = "dataset/exports/phrase-v3/prepared-v2/freeze.json";
const RESOLUTION = "dataset/reports/phrase-v3-resolution-phase3-20261212T093358Z-02031ea2.json";
const SPLIT = "dataset/splits/phrase-v3-split-phase3-20261212T093358Z-02031ea2.json";
const FEATURE_ORDER = ["right.xyz[63]", "left.xyz[63]", "right.present", "left.present"] as const;

const readBytes = (relativePath: string) => readFile(path.join(ROOT, relativePath));
async function readJSON<T>(relativePath: string): Promise<T> {
  return JSON.parse((await readBytes(relativePath)).toString("utf8")) as T;
}
const fileHash = async (relativePath: string) => sha256(await readBytes(relativePath));
const requireMatch = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };

export async function createPreparedV2Freeze() {
  requireMatch(path.resolve(ROOT, PREPARED).startsWith(path.resolve(ROOT, "dataset/exports/phrase-v3/prepared-v2") + path.sep), "Unexpected workspace root");

  const [preparedBytes, preparedManifestBytes, resolutionBytes, splitBytes] = await Promise.all([
    readBytes(PREPARED), readBytes(PREPARED_MANIFEST), readBytes(RESOLUTION), readBytes(SPLIT),
  ]);
  const prepared = validatePrepared(JSON.parse(preparedBytes.toString("utf8")) as Prepared);
  const preparedManifest = JSON.parse(preparedManifestBytes.toString("utf8"));
  const resolution = JSON.parse(resolutionBytes.toString("utf8"));
  const split = JSON.parse(splitBytes.toString("utf8"));
  const canonicalPreparedSha256 = hash(prepared);

  requireMatch(sha256(preparedBytes) === APPROVED.preparedFileSha256, "Prepared-v2 file bytes differ from approved hash");
  requireMatch(canonicalPreparedSha256 === APPROVED.preparedSha256, "Prepared-v2 canonical hash differs from approved hash");
  requireMatch(sha256(preparedManifestBytes) === APPROVED.preparedManifestSha256, "Prepared-v2 manifest differs from approved hash");
  requireMatch(preparedManifest.preparedSha256 === canonicalPreparedSha256, "Prepared-v2 manifest canonical hash mismatch");
  requireMatch(prepared.sourceManifestSha256 === APPROVED.sourceManifestSha256, "Prepared-v2 source manifest identity mismatch");
  requireMatch(preparedManifest.sourceManifestSha256 === APPROVED.sourceManifestSha256, "Prepared-v2 manifest source identity mismatch");
  requireMatch(sha256(resolutionBytes) === APPROVED.resolutionSha256, "Approved resolution manifest hash mismatch");
  requireMatch(sha256(splitBytes) === APPROVED.splitSha256, "Approved split manifest hash mismatch");
  requireMatch(resolution.sourceManifestSha256 === APPROVED.sourceManifestSha256, "Resolution manifest is bound to another source set");
  requireMatch(split.sourceManifestSha256 === APPROVED.sourceManifestSha256, "Split manifest is bound to another source set");
  requireMatch(hash(prepared.vocabulary) === hash(PHRASE_VOCABULARY), "Prepared vocabulary differs from current vocabulary module");
  requireMatch(JSON.stringify(prepared.inputShape) === "[32,128]", "Prepared-v2 input shape mismatch");
  requireMatch(prepared.preprocessingVersion === "phrase-frame-index-v1", "Unexpected preprocessing version");
  requireMatch(prepared.coverage.test[6] === 0, "P003 held-out test unexpectedly contains Unknown samples");
  requireMatch(JSON.stringify(FEATURE_ORDER) === JSON.stringify(["right.xyz[63]", "left.xyz[63]", "right.present", "left.present"]), "Feature order declaration mismatch");
  const trainSource = (await readBytes("research/phrase/train.ts")).toString("utf8");
  const preprocessingSource = (await readBytes("src/@modules/phrase-recognition/preprocess.ts")).toString("utf8");
  requireMatch(trainSource.includes(`featureOrder: ["${FEATURE_ORDER.join('", "')}"]`), "Training contract does not declare the approved feature order");
  requireMatch(trainSource.includes("inputShape: [32, 128]"), "Training implementation input shape differs");
  requireMatch(preprocessingSource.includes('classification.label === "Right" ? 0 : 1'), "Preprocessing implementation does not place Right first");
  validatePhraseFeatures(prepared.groups.train[0]?.values ?? []);

  const audit = await auditDataset("dataset/phrase-training");
  requireMatch(audit.sourceManifestSha256 === APPROVED.sourceManifestSha256, "Current source bundle inventory differs from approved source manifest");
  requireMatch(audit.files.length === 15, "Unexpected number of source bundles");
  requireMatch(audit.exclusions.length === 0, "Source audit has excluded occurrences");

  const sourcePaths = [
    "research/phrase/data.ts",
    "research/phrase/train.ts",
    "research/phrase/cli.mts",
    "scripts/phrase-audit.mts",
    "src/@modules/phrase-recognition/preprocess.ts",
    "src/@modules/research/phrase-training/dataset.ts",
    "src/@modules/research/phrase-training/vocabulary.ts",
    "dataset/manifests/phrase-v3-vocabulary.json",
  ];
  const sourceCodeSha256 = Object.fromEntries(await Promise.all(sourcePaths.map(async p => [p, await fileHash(p)])));
  const vocabularyPath = "dataset/manifests/phrase-v3-vocabulary.json";
  const preprocessingPath = "src/@modules/phrase-recognition/preprocess.ts";
  const trainPath = "research/phrase/train.ts";
  const freezeGeneratorSha256 = sha256(await readFile(new URL(import.meta.url)));
  const sourceBundleHashes = audit.files.map(file => ({ path: `dataset/phrase-training/${file.file}`, sha256: file.sha256 }));
  const recordedFiles = Object.fromEntries([
    [PREPARED, sha256(preparedBytes)],
    [PREPARED_MANIFEST, sha256(preparedManifestBytes)],
    [RESOLUTION, sha256(resolutionBytes)],
    [SPLIT, sha256(splitBytes)],
    ...sourceBundleHashes.map(item => [item.path, item.sha256]),
  ]);

  const manifest = {
    schemaVersion: 1,
    kind: "bdsl-phrase-prepared-freeze-v1",
    release: "prepared-v2",
    status: "frozen",
    frozenAt: new Date().toISOString(),
    provenance: "Phase 5 owner-authorized freeze; generated from previously approved Phase 3 manifests and prepared-v2 artifact.",
    preparedSha256: canonicalPreparedSha256,
    preparedHashAlgorithm: "SHA-256 of JSON.stringify(parsed prepared.json)",
    sourceManifestSha256: APPROVED.sourceManifestSha256,
    recordedFiles,
    sourceBundles: sourceBundleHashes,
    resolutionManifest: { path: RESOLUTION, sha256: sha256(resolutionBytes), sourceManifestSha256: resolution.sourceManifestSha256, choices: resolution.choices.length },
    splitManifest: { path: SPLIT, sha256: sha256(splitBytes), sourceManifestSha256: split.sourceManifestSha256, validationUnit: split.validationUnit, splits: split.splits },
    vocabulary: { path: vocabularyPath, sha256: sourceCodeSha256[vocabularyPath], canonicalSha256: hash(prepared.vocabulary), version: prepared.vocabulary.version, reviewStatus: prepared.vocabulary.reviewStatus },
    preprocessing: { version: prepared.preprocessingVersion, path: preprocessingPath, sha256: sourceCodeSha256[preprocessingPath], inputShape: prepared.inputShape, featureOrder: FEATURE_ORDER },
    trainingConfiguration: { identity: "research/phrase/train.ts DEFAULT_CONFIG", config: DEFAULT_CONFIG, canonicalSha256: hash(DEFAULT_CONFIG), sourcePath: trainPath, sourceSha256: sourceCodeSha256[trainPath], architectureConstants: { denseUnits: 16, classWeightCap: 3 } },
    implementationSourceSha256: { ...sourceCodeSha256, "research/phrase/freeze-v2.mts": freezeGeneratorSha256 },
    modelTrainingStarted: false,
    modelsEvaluated: false,
    deploymentApproved: false,
  };

  await writeFile(path.join(ROOT, OUTPUT), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  return { path: OUTPUT, manifestSha256: await fileHash(OUTPUT), recordedFiles: Object.keys(recordedFiles).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  createPreparedV2Freeze().then(result => console.info(JSON.stringify(result, null, 2))).catch(error => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
