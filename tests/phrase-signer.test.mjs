import assert from 'node:assert/strict';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AUTH_DOMAIN_PREFIX, canonicalize, deriveKeyIdFromSpkiDer, validateApprovalEnvelope, verifyApproval } from '../research/phrase/authorization.ts';
import { signApprovalPayload, writeApprovalExclusive } from '../../offline-bdsl-phrase-signer/src/signer.mts';

const domain = 'BDSL-PHRASE-PHASE6-TRAINING';
const hash = 'a'.repeat(64);
function fixture() {
  const pair = generateKeyPairSync('ed25519');
  const spki = pair.publicKey.export({ format: 'der', type: 'spki' });
  const keyId = deriveKeyIdFromSpkiDer(spki);
  const payload = {
    schema: 'bdsl-phrase-approval/v1', domain, approvalId: 'signer-test', keyId,
    issuedAt: '2026-12-12T00:00:00Z', expiresAt: '2026-12-12T01:00:00Z', nonce: Buffer.alloc(32, 11).toString('base64url'), operation: 'train',
    freeze: { path: 'dataset/exports/phrase-v3/prepared-v2/freeze.json', sha256: hash },
    trainValidationView: { path: 'dataset/exports/phrase-v3/views/view-test', manifestSha256: hash, contentSha256: hash },
    trainingConfigSha256: hash, trainingImplementationSha256: hash, outputRunId: 'run-signer-test',
  };
  const registry = { schema: 'bdsl-phrase-trusted-keys/v1', keys: [{ keyId, publicKeySpkiBase64: Buffer.from(spki).toString('base64'), domains: [domain], notBefore: '2026-01-01T00:00:00Z', notAfter: '2027-01-01T00:00:00Z' }], revoked: [] };
  return { pair, payload, registry };
}

test('offline signer output matches verifier signature bytes exactly', () => {
  const f = fixture(), now = new Date('2026-12-12T00:30:00Z');
  const raw = signApprovalPayload(f.payload, f.pair.privateKey, f.registry, now);
  assert.equal(raw, canonicalize(JSON.parse(raw)));
  const envelope = validateApprovalEnvelope(raw);
  const expected = sign(null, Buffer.concat([Buffer.from(AUTH_DOMAIN_PREFIX), Buffer.from(canonicalize(f.payload))]), f.pair.privateKey).toString('base64');
  assert.equal(envelope.signature, expected);
  assert.deepEqual(verifyApproval(raw, f.registry, now), f.payload);
});

test('offline signer refuses cross-domain signing and a key not matching the payload fingerprint', () => {
  const f = fixture(), privateKey = f.pair.privateKey;
  const p7 = {
    schema: f.payload.schema, domain: 'BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION', approvalId: f.payload.approvalId, keyId: f.payload.keyId,
    issuedAt: f.payload.issuedAt, expiresAt: f.payload.expiresAt, nonce: f.payload.nonce, operation: 'evaluate-selected-model', freeze: f.payload.freeze,
    run: { runId: 'run', runManifestSha256: 'a'.repeat(64), selectionManifestSha256: 'b'.repeat(64) },
    selectedModel: { architecture: 'gru', modelJsonSha256: 'c'.repeat(64), weightsSha256: 'd'.repeat(64), inferenceContractSha256: 'e'.repeat(64) },
    evaluationImplementationSha256: 'f'.repeat(64), outputEvaluationId: 'eval',
  };
  assert.throws(() => signApprovalPayload(p7, privateKey, f.registry, new Date('2026-12-12T00:30:00Z')), /not authorized/);
  const other = generateKeyPairSync('ed25519');
  assert.throws(() => signApprovalPayload(f.payload, other.privateKey, f.registry, new Date('2026-12-12T00:30:00Z')), /does not match/);
});

test('offline signer rejects unknown payload fields and exclusive output never overwrites', async () => {
  const f = fixture(), root = await mkdtemp(path.join(os.tmpdir(), 'phrase-offline-signer-'));
  try {
    assert.throws(() => signApprovalPayload({ ...f.payload, injected: true }, f.pair.privateKey, f.registry, new Date('2026-12-12T00:30:00Z')), /Invalid Phase 6/);
    const raw = signApprovalPayload(f.payload, f.pair.privateKey, f.registry, new Date('2026-12-12T00:30:00Z'));
    const output = path.join(root, 'approval.json');
    const appRoot = path.join(root, 'application'); await mkdir(appRoot);
    await assert.rejects(writeApprovalExclusive(path.join(appRoot, 'approval.json'), raw, appRoot), /outside the application/);
    await writeApprovalExclusive(output, raw, appRoot);
    assert.equal(await readFile(output, 'utf8'), raw);
    await assert.rejects(writeApprovalExclusive(output, 'replacement'));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('signer key ID derives from canonical SPKI and verification uses that same public key', () => {
  const f = fixture(), derived = deriveKeyIdFromSpkiDer(createPublicKey(f.pair.privateKey).export({ format: 'der', type: 'spki' }));
  assert.equal(f.payload.keyId, derived);
  assert.equal(derived, `ed25519-sha256-${createHash('sha256').update(f.registry.keys[0].publicKeySpkiBase64, 'base64').digest('hex')}`);
});
