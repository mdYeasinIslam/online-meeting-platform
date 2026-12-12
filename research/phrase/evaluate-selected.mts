import * as tf from "@tensorflow/tfjs";
import { createHash } from "node:crypto";
import { open, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadModel } from "../temporal/model.ts";
import { assertApprovalNonceConsumed, assertPhase7ApprovalScope, verifyApprovalFile, consumeApprovalNonce, codeIdentity, canonicalize, readFileNoFollow, type Phase6Approval, type Phase7Approval } from "./authorization.ts";
import { hash, sha256, validatePrepared, type Prepared, type Recording } from "./data.ts";
import { metrics } from "./metrics.ts";
import { APPROVED_PREPARED_V2_FREEZE_SHA256, PREPARED_V2_PATH, PREPARED_V2_FREEZE_PATH, readTrainValidationView } from "./view.ts";
import { TRAINING_IMPLEMENTATION_FILES } from "./train.ts";

const exportRoot = () => path.resolve("dataset/exports/phrase-v3");
const PREPARED = PREPARED_V2_PATH;
const FREEZE = PREPARED_V2_FREEZE_PATH;
export const EVALUATION_IMPLEMENTATION_FILES = ["research/phrase/authorization.ts", "research/phrase/data.ts", "research/phrase/evaluate-selected.mts", "research/phrase/metrics.ts", "research/phrase/train.ts", "research/phrase/view.ts", "research/temporal/model.ts", "package-lock.json"] as const;
const read = async (file: string) => readFileNoFollow(file, 128 * 1024 * 1024);
const safePrivatePath = async (directory: string) => {
  const resolved = path.resolve(directory);
  const root = exportRoot();
  if (!resolved.startsWith(root + path.sep) || resolved === path.join(root, "run-v1") || resolved.startsWith(path.join(root, "run-v1") + path.sep)) throw new Error("Evaluation is restricted to a new private run directory");
  if (await realpath(root) !== root || await realpath(resolved) !== resolved) throw new Error("Evaluation run path must not be symlinked");
  return resolved;
};
async function readRegular(file: string) {
  return readFileNoFollow(file, 128 * 1024 * 1024);
}
function infer(model: tf.LayersModel, rows: Recording[]) {
  return tf.tidy(() => (model.predict(tf.tensor3d(rows.map(r => r.values), [rows.length, 32, 128])) as tf.Tensor).arraySync() as number[][]);
}
function digest(fileBytes: Uint8Array) { return createHash("sha256").update(fileBytes).digest("hex"); }

export async function verifyFreezeRecordedArtifacts(freezeBytes: Uint8Array, expectedFreezeSha256: string) {
  if (digest(freezeBytes) !== expectedFreezeSha256 || digest(freezeBytes) !== APPROVED_PREPARED_V2_FREEZE_SHA256) throw new Error("Prepared-v2 freeze bytes differ from the independently pinned freeze identity");
  const freeze = JSON.parse(Buffer.from(freezeBytes).toString("utf8"));
  if (!freeze || freeze.kind !== "bdsl-phrase-prepared-freeze-v1" || freeze.release !== "prepared-v2" || freeze.status !== "frozen" || !freeze.recordedFiles || typeof freeze.recordedFiles !== "object" || Array.isArray(freeze.recordedFiles) || freeze.recordedFiles[PREPARED] === undefined) throw new Error("Prepared-v2 freeze manifest has an invalid identity or recorded-file map");
  for (const [relative, expectedHash] of Object.entries(freeze.recordedFiles as Record<string, unknown>)) {
    if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes("..") || typeof expectedHash !== "string" || !/^[a-f0-9]{64}$/.test(expectedHash)) throw new Error("Invalid freeze recorded-file entry");
    if (/\.zip$/i.test(relative)) throw new Error("Archive inputs are not valid freeze-recorded evaluation artifacts");
    const bytes = await readRegular(path.resolve(relative));
    if (digest(bytes) !== expectedHash) throw new Error(`Frozen artifact hash mismatch: ${relative}`);
  }
  return { freeze, preparedBytes: await readRegular(PREPARED) };
}

export async function evaluateSelectedModel(runDirectory: string, approvalFile: string) {
  const directory = await safePrivatePath(runDirectory), runId = path.basename(directory);
  const [runBytes, completedBytes, selectionBytes] = await Promise.all([readRegular(path.join(directory, "run.json")), readRegular(path.join(directory, "completed.json")), readRegular(path.join(directory, "selection.json"))]);
  const run = JSON.parse(runBytes.toString("utf8")), completed = JSON.parse(completedBytes.toString("utf8")), selection = JSON.parse(selectionBytes.toString("utf8"));
  if (run.kind !== "bdsl-phrase-training-run-v1" || run.runId !== runId || run.status !== "complete" || run.purpose !== "real-recordings" || completed.kind !== "bdsl-phrase-training-complete-v1" || completed.runId !== runId || completed.trainingComplete !== true || completed.testEvaluated !== false || selection.architecture !== completed.architecture || !Array.isArray(selection.candidates) || !selection.candidates.length || selection.criterion !== "minimum best validation loss" || selection.candidates[0]?.architecture !== selection.architecture || selection.candidates.some((c: { architecture: string; validationLoss: number }, i: number, a: { architecture: string; validationLoss: number }[]) => !["baseline", "gru", "lstm"].includes(c.architecture) || !Number.isFinite(c.validationLoss) || i > 0 && c.validationLoss < a[i - 1].validationLoss) || new Set(selection.candidates.map((c: { architecture: string }) => c.architecture)).size !== selection.candidates.length || hash(run.config) !== completed.trainingConfigSha256) throw new Error("Run is not a completed validation-selected model");
  if (run.freezeSha256 !== completed.freezeSha256 || run.viewManifestSha256 !== completed.viewManifestSha256 || run.trainingConfigSha256 !== completed.trainingConfigSha256 || run.trainingImplementationSha256 !== completed.trainingImplementationSha256 || run.authorizationSha256 !== completed.authorizationSha256 || run.phase6ApprovalFile !== completed.phase6ApprovalFile) throw new Error("Run and completion records disagree");
  const { view, manifest: viewManifest } = await readTrainValidationView(run.viewDirectory, run.viewManifestSha256);
  if (view.freezeSha256 !== completed.freezeSha256 || view.preparedSha256 !== completed.preparedHash || viewManifest.trainingConfiguration.canonicalSha256 !== completed.trainingConfigSha256) throw new Error("Run train/validation view identity mismatch");
  const phase6 = await verifyApprovalFile(path.resolve(run.phase6ApprovalFile), "BDSL-PHRASE-PHASE6-TRAINING") as Phase6Approval;
  const currentTrainingImplementationSha256 = await codeIdentity([...TRAINING_IMPLEMENTATION_FILES]);
  if (sha256(canonicalize(phase6)) !== run.authorizationSha256 || phase6.approvalId !== run.approvalId || phase6.outputRunId !== runId || phase6.freeze.sha256 !== run.freezeSha256 || phase6.trainValidationView.manifestSha256 !== run.viewManifestSha256 || phase6.trainValidationView.contentSha256 !== run.trainValidationViewSha256 || phase6.trainingConfigSha256 !== run.trainingConfigSha256 || phase6.trainingImplementationSha256 !== run.trainingImplementationSha256 || currentTrainingImplementationSha256 !== phase6.trainingImplementationSha256) throw new Error("Original Phase 6 training authorization does not match this run or current training implementation");
  await assertApprovalNonceConsumed(phase6);
  const architecture = selection.architecture;
  if (!["baseline", "gru", "lstm"].includes(architecture)) throw new Error("Invalid selected architecture");
  const threshold = selection.calibration?.threshold;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error("Invalid validation-frozen rejection threshold");
  const modelDirectory = path.join(directory, architecture);
  if (await realpath(modelDirectory) !== modelDirectory) throw new Error("Selected model path must not be symlinked");
  const modelPath = path.join(modelDirectory, "model.json"), weightsPath = path.join(modelDirectory, "weights.bin"), contractPath = path.join(modelDirectory, "inference-contract.json");
  const [modelBytes, weightsBytes, contractBytes] = await Promise.all([readRegular(modelPath), readRegular(weightsPath), readRegular(contractPath)]);
  const contract = JSON.parse(contractBytes.toString("utf8"));
  const modelJsonSha256 = digest(modelBytes), weightsSha256 = digest(weightsBytes), inferenceContractSha256 = digest(contractBytes);
  if (modelJsonSha256 !== completed.modelSha256 || weightsSha256 !== completed.weightsSha256 || inferenceContractSha256 !== completed.inferenceContractSha256 || contract.preparedHash !== completed.preparedHash || JSON.stringify(contract.inputShape) !== "[32,128]" || JSON.stringify(contract.featureOrder) !== JSON.stringify(["right.xyz[63]", "left.xyz[63]", "right.present", "left.present"])) throw new Error("Selected model artifact hash or feature contract differs from completed run");
  const implSha256 = await codeIdentity([...EVALUATION_IMPLEMENTATION_FILES]);
  const approval = await verifyApprovalFile(approvalFile, "BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION") as Phase7Approval;
  assertPhase7ApprovalScope(approval, { freezePath: FREEZE, freezeSha256: completed.freezeSha256, runId, runManifestSha256: digest(runBytes), selectionManifestSha256: digest(selectionBytes), architecture, modelJsonSha256, weightsSha256, inferenceContractSha256, evaluationImplementationSha256: implSha256 });
  await consumeApprovalNonce(approval);
  const lockPath = path.join(directory, "heldout-evaluation.lock"), lockHandle = await open(lockPath, "wx", 0o600);
  try { await lockHandle.writeFile(`${JSON.stringify({ approvalId: approval.approvalId, keyId: approval.keyId, at: new Date().toISOString() })}\n`); await lockHandle.sync(); } finally { await lockHandle.close(); }

  // Test data is first opened only after Phase 7 authorization and one-time nonce consumption.
  const freezeBytes = await readRegular(FREEZE);
  // Independently verify every file bound by the immutable freeze before opening
  // Prepared-v2. The manifest hash is fixed above, so the map cannot be weakened.
  const { freeze, preparedBytes } = await verifyFreezeRecordedArtifacts(freezeBytes, approval.freeze.sha256);
  const prepared = validatePrepared(JSON.parse(Buffer.from(preparedBytes).toString("utf8")) as Prepared);
  if (hash(prepared) !== freeze.preparedSha256 || prepared.sourceManifestSha256 !== freeze.sourceManifestSha256 || hash(prepared.vocabulary) !== freeze.vocabulary?.canonicalSha256) throw new Error("Prepared-v2 data does not match freeze");
  await tf.setBackend("cpu"); await tf.ready();
  const model = await loadModel(modelDirectory);
  let output: number[][];
  try { output = infer(model, prepared.groups.test); } finally { model.dispose(); }
  const result = { schemaVersion: 1, kind: "bdsl-phrase-heldout-evaluation-v1", evaluationId: approval.outputEvaluationId, runId, architecture, freezeSha256: approval.freeze.sha256, preparedSha256: freeze.preparedSha256, runManifestSha256: digest(runBytes), selectionManifestSha256: digest(selectionBytes), selectedModel: { modelJsonSha256, weightsSha256, inferenceContractSha256 }, evaluationImplementationSha256: implSha256, authorizationSha256: sha256(canonicalize(approval)), approvalId: approval.approvalId, keyId: approval.keyId, threshold, test: metrics(prepared.groups.test.map(r => r.label), output, threshold), testRecords: prepared.groups.test.length, testUnknownCoverage: prepared.coverage.test[6], evaluatedAt: new Date().toISOString() };
  const target = path.join(directory, `evaluation-${approval.outputEvaluationId}.json`);
  await writeFile(target, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  return { path: target, sha256: sha256(await read(target)) };
}
