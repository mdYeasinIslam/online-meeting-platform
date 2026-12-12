import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AUTH_DOMAIN_PREFIX, assertApprovalNonceConsumed, assertPhase6ApprovalScope, assertPhase7ApprovalScope, canonicalize, consumeApprovalNonce, deriveKeyIdFromSpkiDer, loadPinnedRegistry, newApprovalNonce, readFileNoFollow, validateApprovalEnvelope, validateTrustedRegistry, verifyApproval } from '../research/phrase/authorization.ts';

const hash = 'a'.repeat(64);
function fixture(domain = 'BDSL-PHRASE-PHASE6-TRAINING') {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keyId = deriveKeyIdFromSpkiDer(publicKey.export({ format: 'der', type: 'spki' }));
  const payload = domain === 'BDSL-PHRASE-PHASE6-TRAINING' ? {
    schema: 'bdsl-phrase-approval/v1', domain, approvalId: 'approval-test-1', keyId,
    issuedAt: '2026-12-12T00:00:00Z', expiresAt: '2026-12-12T01:00:00Z', nonce: Buffer.alloc(32, 7).toString('base64url'), operation: 'train',
    freeze: { path: 'dataset/exports/phrase-v3/prepared-v2/freeze.json', sha256: hash },
    trainValidationView: { path: 'dataset/exports/phrase-v3/views/view-1', manifestSha256: hash, contentSha256: hash },
    trainingConfigSha256: hash, trainingImplementationSha256: hash, outputRunId: 'run-test-1',
  } : {
    schema: 'bdsl-phrase-approval/v1', domain, approvalId: 'approval-test-2', keyId,
    issuedAt: '2026-12-12T00:00:00Z', expiresAt: '2026-12-12T01:00:00Z', nonce: Buffer.alloc(32, 8).toString('base64url'), operation: 'evaluate-selected-model',
    freeze: { path: 'dataset/exports/phrase-v3/prepared-v2/freeze.json', sha256: hash },
    run: { runId: 'run-test-1', runManifestSha256: hash, selectionManifestSha256: hash },
    selectedModel: { architecture: 'gru', modelJsonSha256: hash, weightsSha256: hash, inferenceContractSha256: hash },
    evaluationImplementationSha256: hash, outputEvaluationId: 'eval-test-1',
  };
  const signature = sign(null, Buffer.concat([Buffer.from(AUTH_DOMAIN_PREFIX), Buffer.from(canonicalize(payload))]), privateKey).toString('base64');
  const envelope = { payload, signature };
  const registry = { schema: 'bdsl-phrase-trusted-keys/v1', keys: [{ keyId, publicKeySpkiBase64: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), domains: [domain], notBefore: '2026-01-01T00:00:00Z', notAfter: '2027-01-01T00:00:00Z' }], revoked: [] };
  return { payload, envelope, registry, raw: canonicalize(envelope) };
}

test('canonical JSON sorts keys and rejects non-JSON numbers and lone surrogates', () => {
  assert.equal(canonicalize({ z: 1, a: [true, 'x'] }), '{"a":[true,"x"],"z":1}');
  assert.equal(canonicalize([333333333.33333329, 1e30, 4.5, 2e-3, 1e-27]), '[333333333.3333333,1e+30,4.5,0.002,1e-27]');
  assert.throws(() => canonicalize(Number.NaN), /non-finite/);
  assert.throws(() => canonicalize('\ud800'), /lone surrogates/);
  assert.throws(() => canonicalize({ ['\ud800']: true }), /lone surrogates/);
});

test('approval nonce uses 32 cryptographically random bytes', () => {
  const a = newApprovalNonce(), b = newApprovalNonce();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(Buffer.from(a, 'base64url').length, 32);
  assert.notEqual(a, b);
});

test('valid Phase 6 and Phase 7 approvals verify only for their registered domain', () => {
  for (const domain of ['BDSL-PHRASE-PHASE6-TRAINING', 'BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION']) {
    const f = fixture(domain);
    assert.deepEqual(validateApprovalEnvelope(f.raw).payload, f.payload);
    assert.deepEqual(verifyApproval(f.raw, f.registry, new Date('2026-12-12T00:30:00Z')), f.payload);
    const wrongDomainRegistry = structuredClone(f.registry);
    wrongDomainRegistry.keys[0].domains = [domain === 'BDSL-PHRASE-PHASE6-TRAINING' ? 'BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION' : 'BDSL-PHRASE-PHASE6-TRAINING'];
    assert.throws(() => verifyApproval(f.raw, wrongDomainRegistry, new Date('2026-12-12T00:30:00Z')), /not trusted/);
  }
});

test('Phase 6 and Phase 7 approvals are bound to distinct exact scopes', () => {
  const p6 = fixture().payload;
  const expected6 = { freezePath: p6.freeze.path, freezeSha256: p6.freeze.sha256, viewPath: p6.trainValidationView.path, viewManifestSha256: p6.trainValidationView.manifestSha256, viewContentSha256: p6.trainValidationView.contentSha256, trainingConfigSha256: p6.trainingConfigSha256, trainingImplementationSha256: p6.trainingImplementationSha256, outputRunId: p6.outputRunId };
  assert.doesNotThrow(() => assertPhase6ApprovalScope(p6, expected6));
  for (const key of Object.keys(expected6)) assert.throws(() => assertPhase6ApprovalScope(p6, { ...expected6, [key]: `${expected6[key]}-changed` }), /scope mismatch/);
  const p7 = fixture('BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION').payload;
  const expected7 = { freezePath: p7.freeze.path, freezeSha256: p7.freeze.sha256, runId: p7.run.runId, runManifestSha256: p7.run.runManifestSha256, selectionManifestSha256: p7.run.selectionManifestSha256, architecture: p7.selectedModel.architecture, modelJsonSha256: p7.selectedModel.modelJsonSha256, weightsSha256: p7.selectedModel.weightsSha256, inferenceContractSha256: p7.selectedModel.inferenceContractSha256, evaluationImplementationSha256: p7.evaluationImplementationSha256 };
  assert.doesNotThrow(() => assertPhase7ApprovalScope(p7, expected7));
  for (const key of Object.keys(expected7)) assert.throws(() => assertPhase7ApprovalScope(p7, { ...expected7, [key]: key === 'architecture' ? 'lstm' : `${expected7[key]}-changed` }), /scope mismatch/);
});

test('signature, canonical envelope, expiry and revocation tampering are rejected', () => {
  const f = fixture();
  assert.throws(() => verifyApproval(f.raw.replace('run-test-1', 'run-other'), f.registry, new Date('2026-12-12T00:30:00Z')));
  assert.throws(() => validateApprovalEnvelope(`${f.raw}\n`), /canonical JSON/);
  const withUnknown = structuredClone(f.envelope); withUnknown.payload.unapprovedField = true;
  assert.throws(() => validateApprovalEnvelope(canonicalize(withUnknown)), /Invalid Phase 6/);
  const duplicateKey = f.raw.replace('"operation":"train"', '"operation":"train","operation":"train"');
  assert.throws(() => validateApprovalEnvelope(duplicateKey), /canonical JSON/);
  assert.throws(() => verifyApproval(f.raw, f.registry, new Date('2026-12-12T02:00:00Z')), /validity window/);
  const revoked = structuredClone(f.registry); revoked.revoked.push({ keyId: f.payload.keyId, effectiveAt: '2026-12-01T00:00:00Z', reason: 'test revocation' });
  assert.throws(() => verifyApproval(f.raw, revoked, new Date('2026-12-12T00:30:00Z')), /revoked/);
});

test('registry rejects key fingerprint mismatch, malformed/non-canonical SPKI and cross-domain roles', () => {
  const f = fixture();
  const wrongId = structuredClone(f.registry); wrongId.keys[0].keyId = 'ed25519-sha256-' + '0'.repeat(64);
  assert.throws(() => validateTrustedRegistry(wrongId), /fingerprint/);
  const invalidSpki = structuredClone(f.registry); invalidSpki.keys[0].publicKeySpkiBase64 = 'bm90LXNwa2k=';
  assert.throws(() => validateTrustedRegistry(invalidSpki), /Invalid registered Ed25519/);
  const nonCanonical = structuredClone(f.registry); nonCanonical.keys[0].publicKeySpkiBase64 += '\n';
  assert.throws(() => validateTrustedRegistry(nonCanonical));
  const bothRoles = structuredClone(f.registry); bothRoles.keys[0].domains.push('BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION');
  assert.throws(() => validateTrustedRegistry(bothRoles), /non-exclusive/);
});

test('approval schema rejects impossible calendar timestamps', () => {
  const f = fixture(), payload = structuredClone(f.payload);
  payload.issuedAt = '2026-02-30T00:00:00Z';
  assert.throws(() => validateApprovalEnvelope(canonicalize({ payload, signature: f.envelope.signature })), /metadata/);
});

test('rotation accepts distinct fingerprinted keys and revocation rejects the old key', () => {
  const old = fixture(), replacement = fixture();
  const registry = { schema: 'bdsl-phrase-trusted-keys/v1', keys: [...old.registry.keys, ...replacement.registry.keys], revoked: [] };
  assert.deepEqual(verifyApproval(old.raw, registry, new Date('2026-12-12T00:30:00Z')), old.payload);
  const rotated = { ...registry, revoked: [{ keyId: old.payload.keyId, effectiveAt: '2026-12-12T00:00:00Z', reason: 'rotated in fixture' }] };
  assert.throws(() => verifyApproval(old.raw, rotated, new Date('2026-12-12T00:30:00Z')), /revoked/);
  assert.deepEqual(verifyApproval(replacement.raw, rotated, new Date('2026-12-12T00:30:00Z')), replacement.payload);
});

test('trusted registry requires its external SHA-256 pin and canonical bytes', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'phrase-keyring-'));
  try {
    const f = fixture(), file = path.join(root, 'registry.json'), bytes = canonicalize(f.registry);
    await writeFile(file, bytes, { mode: 0o600 });
    assert.deepEqual(await loadPinnedRegistry(file, createHash('sha256').update(bytes).digest('hex')), f.registry);
    await assert.rejects(loadPinnedRegistry(file, '0'.repeat(64)), /does not match/);
    await writeFile(file, `${bytes}\n`, { mode: 0o600 });
    await assert.rejects(loadPinnedRegistry(file, createHash('sha256').update(`${bytes}\n`).digest('hex')), /canonical JSON/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('security file reader rejects symlinks and non-regular files', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'phrase-safe-read-'));
  try {
    const target = path.join(root, 'target'); await writeFile(target, 'secret fixture', { mode: 0o600 });
    const link = path.join(root, 'link'); await symlink(target, link);
    await assert.rejects(readFileNoFollow(link));
    await assert.rejects(readFileNoFollow(root));
    assert.equal((await readFileNoFollow(target)).toString(), 'secret fixture');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('nonce is consumed atomically; concurrent replay allows exactly one caller', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'phrase-auth-'));
  try {
    const p = fixture().payload;
    const outcomes = await Promise.allSettled([consumeApprovalNonce(p, root), consumeApprovalNonce(p, root)]);
    assert.equal(outcomes.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(outcomes.filter(x => x.status === 'rejected').length, 1);
    assert.match(String(outcomes.find(x => x.status === 'rejected').reason), /already consumed/);
    const audit = (await import('node:fs/promises')).readFile;
    const entries = (await audit(path.join(root, 'authorization-audit.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].event, 'nonce-consumed');
    assert.ok(await assertApprovalNonceConsumed(p, root));
    await assert.rejects(assertApprovalNonceConsumed({ ...p, approvalId: 'other' }, root), /does not match/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('interrupted and corrupted nonce markers fail closed and require a new nonce', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'phrase-auth-corrupt-'));
  try {
    const p = fixture().payload;
    const token = createHash('sha256').update(`${p.domain}\0${p.keyId}\0${p.nonce}`).digest('hex');
    const nonceDir = path.join(root, 'nonces'); await mkdir(nonceDir, { mode: 0o700 });
    const marker = path.join(nonceDir, `${token}.json`);
    await writeFile(marker, '', { mode: 0o600 }); // Simulates a process dying after wx creation.
    await assert.rejects(consumeApprovalNonce(p, root), /already consumed/);
    await assert.rejects(assertApprovalNonceConsumed(p, root));
    const fresh = { ...p, nonce: Buffer.alloc(32, 9).toString('base64url') };
    const audit = path.join(root, 'authorization-audit.jsonl'); await symlink(path.join(root, 'missing-target'), audit);
    await assert.rejects(consumeApprovalNonce(fresh, root)); // Marker is durable before audit failure.
    await assert.rejects(consumeApprovalNonce(fresh, root), /already consumed/);
    const freshToken = createHash('sha256').update(`${fresh.domain}\0${fresh.keyId}\0${fresh.nonce}`).digest('hex');
    const freshMarker = path.join(nonceDir, `${freshToken}.json`);
    assert.ok((await readFile(freshMarker, 'utf8')).includes('bdsl-phrase-consumed-nonce/v1'));
  } finally { await rm(root, { recursive: true, force: true }); }
});
