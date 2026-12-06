import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { auditDataset } from '../scripts/phrase-audit.mts';
import { encodePhraseBundle } from '../src/@modules/research/phrase-training/dataset.ts';
import { trainingSample } from './helpers/phrase-training-fixture.mjs';

async function fixture(run) {
  const root = await mkdtemp(path.join(tmpdir(), 'phrase-audit-'));
  try { await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}
test('recursive discovery quarantines conflicting signer copies and preserves source bytes', async () => fixture(async root => {
  const a = trainingSample(1), b = { ...a, participantId: 'P002' };
  await mkdir(path.join(root, 'nested'));
  const source = encodePhraseBundle([a]);
  await writeFile(path.join(root, 'a.json'), source);
  await writeFile(path.join(root, 'nested/b.json'), encodePhraseBundle([b]));
  const report = await auditDataset(root);
  assert.equal(report.status, 'blocked');
  assert.equal(report.files.length, 2);
  assert.equal(report.counts.uniqueFeatureSequences, 1);
  assert.equal(report.counts.quarantinedOccurrences, 2);
  assert.equal(report.counts.unambiguousCandidateRecordings, 0);
  assert.deepEqual(report.conflicts[0].reasons, ['participantId']);
  assert.equal(await readFile(path.join(root, 'a.json'), 'utf8'), source);
}));
test('identical copies deduplicate globally without changing processed values', async () => fixture(async root => {
  const source = encodePhraseBundle([trainingSample(1)]);
  await writeFile(path.join(root, 'a.json'), source);
  await writeFile(path.join(root, 'b.json'), source);
  const report = await auditDataset(root);
  assert.equal(report.status, 'audited-awaiting-approval');
  assert.equal(report.counts.originalOccurrences, 2);
  assert.equal(report.counts.unambiguousCandidateRecordings, 1);
  assert.equal(report.counts.duplicateOccurrencesRemoved, 1);
  assert.equal(report.frozen, false);
}));
test('invalid sample does not hide valid sibling and incompatible envelope excludes file', async () => fixture(async root => {
  const bundle = JSON.parse(encodePhraseBundle([trainingSample(1), trainingSample(2)]));
  bundle.samples[0].values[0][126] = 0.5;
  await writeFile(path.join(root, 'a.json'), JSON.stringify(bundle));
  await writeFile(path.join(root, 'b.json'), JSON.stringify({ ...bundle, preprocessingVersion: 'other' }));
  const report = await auditDataset(root);
  assert.equal(report.status, 'blocked');
  assert.equal(report.counts.individuallyValidOccurrences, 1);
  assert.equal(report.exclusions.length, 2);
}));
test('label and session conflicts cannot silently deduplicate', async () => fixture(async root => {
  const a = trainingSample(1), b = { ...a, sessionId: 'S002', label: 1, labelId: 'good_morning' };
  await writeFile(path.join(root, 'a.json'), encodePhraseBundle([a]));
  await writeFile(path.join(root, 'b.json'), encodePhraseBundle([b]));
  const report = await auditDataset(root);
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.conflicts[0].reasons, ['sessionId', 'label']);
}));
test('empty and explicitly synthetic source directories cannot produce training candidates', async () => fixture(async root => {
  assert.equal((await auditDataset(root)).status, 'blocked');
  await mkdir(path.join(root, 'synthetic-smoke'));
  await writeFile(path.join(root, 'synthetic-smoke/a.json'), encodePhraseBundle([trainingSample(1)]));
  const report = await auditDataset(root);
  assert.equal(report.counts.unambiguousCandidateRecordings, 0);
  assert.match(report.exclusions[0].reason, /Synthetic/);
}));
