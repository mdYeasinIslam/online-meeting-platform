import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { trainingSample } from './helpers/phrase-training-fixture.mjs';
import { hash } from '../research/phrase/data.ts';
import { APPROVED_PREPARED_V2_CANONICAL_SHA256, APPROVED_PREPARED_V2_FREEZE_SHA256, APPROVED_SOURCE_MANIFEST_SHA256, readTrainValidationView, validateTrainValidationView } from '../research/phrase/view.ts';
import { PHRASE_VOCABULARY } from '../src/@modules/research/phrase-training/vocabulary.ts';

const h = 'b'.repeat(64);
function row(index, label, participantId) {
  const sample = trainingSample(index, label);
  return { id: sample.id, participantId, sessionId: `session-${participantId}`, label, values: sample.values, source: { file: 'fixture-only', index } };
}
function view() {
  const train = Array.from({ length: 7 }, (_, label) => row(label + 100, label, 'signer-a'));
  const validation = Array.from({ length: 7 }, (_, label) => row(label + 200, label, 'signer-b'));
  return {
    schemaVersion: 1, kind: 'bdsl-phrase-train-validation-view-v1', purpose: 'real-recordings', preprocessingVersion: 'phrase-frame-index-v1',
    inputShape: [32, 128], vocabulary: PHRASE_VOCABULARY, sourceManifestSha256: APPROVED_SOURCE_MANIFEST_SHA256, preparedSha256: APPROVED_PREPARED_V2_CANONICAL_SHA256, freezeSha256: APPROVED_PREPARED_V2_FREEZE_SHA256, trainingConfigSha256: '322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5',
    plan: { sourceManifestSha256: APPROVED_SOURCE_MANIFEST_SHA256, validationUnit: 'participant', splits: { train: [{ participantId: 'signer-a' }], validation: [{ participantId: 'signer-b' }] } },
    groups: { train, validation }, coverage: { train: Array(7).fill(1), validation: Array(7).fill(1) }, warnings: [],
  };
}

test('valid train/validation view validates without a test partition', () => {
  const input = view(); assert.doesNotThrow(() => validateTrainValidationView(input));
  assert.deepEqual(Object.keys(input.groups), ['train', 'validation']);
  assert.ok(input.warnings.every(warning => !warning.startsWith('test ')));
});

test('view rejects injected test data, signer overlap, and changed features/coverage', () => {
  const withTest = view(); withTest.groups.test = [];
  assert.throws(() => validateTrainValidationView(withTest), /Incompatible train\/validation/);
  const overlap = view(); overlap.groups.validation[0].participantId = 'signer-a';
  assert.throws(() => validateTrainValidationView(overlap), /assignment mismatch|Participant leakage/);
  const badCoverage = view(); badCoverage.coverage.train[0] = 99;
  assert.throws(() => validateTrainValidationView(badCoverage), /coverage metadata/);
  const badFeatures = view(); badFeatures.groups.validation[0].values[0][0] = Number.NaN;
  assert.throws(() => validateTrainValidationView(badFeatures));
  assert.notEqual(hash(view()), hash(withTest));
});

test('production view validator rejects synthetic smoke purpose', () => {
  const synthetic = view(); synthetic.purpose = 'synthetic-smoke';
  assert.throws(() => validateTrainValidationView(synthetic), /Incompatible train\/validation view contract/);
});

test('view loader rejects paths outside the fixed private export root', async () => {
  await assert.rejects(readTrainValidationView('/tmp/not-a-private-view'), /private phrase export root/);
});

test('Phase 6 trainer has no test-partition access path; Phase 7 gate precedes test loading', async () => {
  const trainSource = await readFile(new URL('../research/phrase/train.ts', import.meta.url), 'utf8');
  const evaluationSource = await readFile(new URL('../research/phrase/evaluate-selected.mts', import.meta.url), 'utf8');
  const reportSource = await readFile(new URL('../research/phrase/report.mts', import.meta.url), 'utf8');
  const cliSource = await readFile(new URL('../research/phrase/cli.mts', import.meta.url), 'utf8');
  assert.doesNotMatch(trainSource, /groups\s*\.\s*test/);
  assert.doesNotMatch(reportSource, /groups\s*\.\s*test/);
  assert.doesNotMatch(trainSource, /function\s+trainPrepared/);
  assert.doesNotMatch(cliSource, /configFile|approved-prepared-sha256/);
  const phase7 = evaluationSource.indexOf('verifyApprovalFile(approvalFile, "BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION")');
  const nonce = evaluationSource.indexOf('await consumeApprovalNonce(approval)');
  const verifyFreeze = evaluationSource.indexOf('verifyFreezeRecordedArtifacts(freezeBytes, approval.freeze.sha256)');
  const testOpen = evaluationSource.indexOf('return { freeze, preparedBytes: await readRegular(PREPARED) }');
  assert.ok(phase7 >= 0 && nonce > phase7 && verifyFreeze > nonce && testOpen >= 0);
  const freezeGate = evaluationSource.indexOf('digest(freezeBytes) !== expectedFreezeSha256');
  assert.ok(freezeGate >= 0 && freezeGate < testOpen);
});
