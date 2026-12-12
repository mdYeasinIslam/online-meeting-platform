import { createHash, createPublicKey, randomBytes, verify as verifySignature } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { mkdir, open, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { AUTH_DOMAIN_PREFIX, canonicalize, decodeCanonicalEd25519Spki, validateApprovalEnvelope, validateTrustedRegistry } from "./approval-schema.ts";
import type { Approval, ApprovalEnvelope, Phase6Approval, Phase7Approval, TrustedRegistry } from "./approval-schema.ts";

export { AUTH_DOMAIN_PREFIX, canonicalize, decodeCanonicalEd25519Spki, deriveKeyIdFromSpkiDer, validateApprovalEnvelope, validateApprovalPayload, validateTrustedRegistry } from "./approval-schema.ts";
export type { Approval, ApprovalDomain, ApprovalEnvelope, Phase6Approval, Phase7Approval, TrustedRegistry } from "./approval-schema.ts";

export const newApprovalNonce = () => randomBytes(32).toString("base64url");
type Registry = TrustedRegistry;
type Envelope = ApprovalEnvelope;

const sha256 = (x: string | Uint8Array) => createHash("sha256").update(x).digest("hex");
const hash = (x: unknown): x is string => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);

/** Read a regular file through a no-follow descriptor and check descriptor/path
 * identity before and after reading. This narrows (but cannot defeat an OS-level
 * attacker racing parent directories) local filesystem TOCTOU exposure. */
export async function readFileNoFollow(file: string, maxBytes = Number.MAX_SAFE_INTEGER): Promise<Buffer> {
  const resolved = path.resolve(file);
  if (await realpath(resolved) !== resolved) throw new Error("File path must not traverse symlinks");
  let flags = fsConstants.O_RDONLY;
  if (fsConstants.O_NOFOLLOW) flags |= fsConstants.O_NOFOLLOW;
  const handle = await open(resolved, flags);
  try {
    const before = await handle.stat();
    if (!before.isFile() || before.size > maxBytes) throw new Error("Expected a bounded regular file");
    const bytes = await handle.readFile();
    const after = await handle.stat();
    if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs || bytes.length !== after.size || await realpath(resolved) !== resolved) throw new Error("File identity changed while being read");
    return bytes;
  } finally { await handle.close(); }
}
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;
const HASH = /^[a-f0-9]{64}$/;
export function verifyApproval(raw: string, registryValue: unknown, now = new Date()): Approval {
  const envelope = validateApprovalEnvelope(raw), payload = envelope.payload;
  validateTrustedRegistry(registryValue);
  const key = registryValue.keys.find(k => k.keyId === payload.keyId);
  if (!key || !key.domains.includes(payload.domain)) throw new Error("Signing key is not trusted for this approval domain");
  const issued = Date.parse(payload.issuedAt), expires = Date.parse(payload.expiresAt), current = now.getTime();
  if (issued > current + 60_000 || expires <= current || issued < Date.parse(key.notBefore) || issued > Date.parse(key.notAfter)) throw new Error("Approval is outside its validity window");
  const revocation = registryValue.revoked.find(r => r.keyId === key.keyId);
  if (revocation && Date.parse(revocation.effectiveAt) <= current) throw new Error("Approval signing key is revoked");
  const signature = Buffer.from(envelope.signature, "base64");
  if (signature.length !== 64) throw new Error("Invalid Ed25519 signature length");
  const { der, keyId } = decodeCanonicalEd25519Spki(key.publicKeySpkiBase64);
  if (keyId !== key.keyId || keyId !== payload.keyId) throw new Error("Trusted key ID does not match approval SPKI fingerprint");
  const publicKey = createPublicKey({ key: der, format: "der", type: "spki" });
  const signedBytes = Buffer.concat([Buffer.from(AUTH_DOMAIN_PREFIX), Buffer.from(canonicalize(payload))]);
  if (!verifySignature(null, signedBytes, publicKey, signature)) throw new Error("Approval signature verification failed");
  return payload;
}

export function assertPhase6ApprovalScope(approval: Phase6Approval, expected: { freezePath: string; freezeSha256: string; viewPath: string; viewManifestSha256: string; viewContentSha256: string; trainingConfigSha256: string; trainingImplementationSha256: string; outputRunId: string }) {
  if (approval.freeze.path !== expected.freezePath || approval.freeze.sha256 !== expected.freezeSha256 || approval.trainValidationView.path !== expected.viewPath || approval.trainValidationView.manifestSha256 !== expected.viewManifestSha256 || approval.trainValidationView.contentSha256 !== expected.viewContentSha256 || approval.trainingConfigSha256 !== expected.trainingConfigSha256 || approval.trainingImplementationSha256 !== expected.trainingImplementationSha256 || approval.outputRunId !== expected.outputRunId) throw new Error("Phase 6 approval scope mismatch");
}

export function assertPhase7ApprovalScope(approval: Phase7Approval, expected: { freezePath: string; freezeSha256: string; runId: string; runManifestSha256: string; selectionManifestSha256: string; architecture: "baseline" | "gru" | "lstm"; modelJsonSha256: string; weightsSha256: string; inferenceContractSha256: string; evaluationImplementationSha256: string }) {
  if (approval.freeze.path !== expected.freezePath || approval.freeze.sha256 !== expected.freezeSha256 || approval.run.runId !== expected.runId || approval.run.runManifestSha256 !== expected.runManifestSha256 || approval.run.selectionManifestSha256 !== expected.selectionManifestSha256 || approval.selectedModel.architecture !== expected.architecture || approval.selectedModel.modelJsonSha256 !== expected.modelJsonSha256 || approval.selectedModel.weightsSha256 !== expected.weightsSha256 || approval.selectedModel.inferenceContractSha256 !== expected.inferenceContractSha256 || approval.evaluationImplementationSha256 !== expected.evaluationImplementationSha256) throw new Error("Phase 7 approval scope mismatch");
}

export async function loadPinnedRegistry(file: string, expectedSha256: string) {
  if (!hash(expectedSha256)) throw new Error("Trusted registry SHA-256 pin is required");
  const resolved = path.resolve(file), project = path.resolve(process.cwd());
  if (!path.isAbsolute(file) || resolved === project || resolved.startsWith(project + path.sep)) throw new Error("Trusted-key registry must be outside the project workspace");
  if (await realpath(resolved) !== resolved) throw new Error("Trusted-key registry path must not be symlinked");
  const info = await stat(resolved);
  if (!info.isFile() || (info.mode & 0o022) !== 0) throw new Error("Trusted-key registry must be a regular file not writable by group or others");
  const bytes = await readFileNoFollow(resolved, 1024 * 1024);
  if (sha256(bytes) !== expectedSha256) throw new Error("Trusted-key registry hash does not match its external pin");
  const text = bytes.toString("utf8"), parsed = JSON.parse(text);
  if (canonicalize(parsed) !== text) throw new Error("Trusted-key registry must use canonical JSON");
  validateTrustedRegistry(parsed); return parsed as Registry;
}

export async function verifyApprovalFile(approvalFile: string, expectedDomain: Approval["domain"], now?: Date) {
  const resolved = path.resolve(approvalFile); let approvalFileSha256 = "unavailable";
  try {
    const approvalsRoot = path.resolve("dataset/exports/phrase-v3/approvals");
    if (!resolved.startsWith(approvalsRoot + path.sep) || await realpath(approvalsRoot) !== approvalsRoot || await realpath(resolved) !== resolved) throw new Error("Approval file must be a non-symlink file under the private approvals directory");
    if (((await stat(approvalsRoot)).mode & 0o077) !== 0) throw new Error("Approval directory must have private permissions");
    const info = await stat(resolved);
    if (!info.isFile() || info.size > 64 * 1024 || (info.mode & 0o077) !== 0) throw new Error("Approval must be a small private regular file");
    const keyring = process.env.PHRASE_APPROVAL_KEYRING, pin = process.env.PHRASE_APPROVAL_KEYRING_SHA256;
    if (!keyring || !pin) throw new Error("External trusted-key registry and SHA-256 pin are required");
    const [rawBytes, registry] = await Promise.all([readFileNoFollow(resolved, 64 * 1024), loadPinnedRegistry(keyring, pin)]);
    const raw = rawBytes.toString("utf8");
    approvalFileSha256 = sha256(raw);
    const payload = verifyApproval(raw, registry, now);
    if (payload.domain !== expectedDomain) throw new Error("Approval domain does not authorize this operation");
    await appendAuditEvent({ event: "approval-signature-verified", expectedDomain, approvalId: payload.approvalId, keyId: payload.keyId, approvalFileSha256, registrySha256: pin });
    return payload;
  } catch (error) {
    await appendAuditEvent({ event: "approval-verification-failed", expectedDomain, approvalFileSha256, errorType: error instanceof Error ? error.name : "unknown" });
    throw error;
  }
}

export async function codeIdentity(paths: string[]) {
  const entries = await Promise.all([...paths].sort().map(async relative => {
    if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes("..")) throw new Error("Invalid implementation identity path");
    const resolved = path.resolve(relative);
    if (!resolved.startsWith(path.resolve(process.cwd()) + path.sep) || await realpath(resolved) !== resolved) throw new Error("Implementation source path is missing or symlinked");
    return { path: relative.replaceAll(path.sep, "/"), sha256: sha256(await readFileNoFollow(resolved)) };
  }));
  return sha256(JSON.stringify(entries));
}

export async function consumeApprovalNonce(payload: Approval, storageRoot = path.resolve("dataset/exports/phrase-v3/security")) {
  const root = path.resolve(storageRoot); await mkdir(root, { recursive: true, mode: 0o700 });
  if (await realpath(root) !== root) throw new Error("Security state directory must not be symlinked");
  if (((await stat(root)).mode & 0o077) !== 0) throw new Error("Security state directory must have private permissions");
  const tokenHash = sha256(`${payload.domain}\0${payload.keyId}\0${payload.nonce}`), marker = path.join(root, "nonces", `${tokenHash}.json`);
  await mkdir(path.dirname(marker), { recursive: true, mode: 0o700 });
  if (await realpath(path.dirname(marker)) !== path.dirname(marker)) throw new Error("Nonce ledger directory must not be symlinked");
  if (((await stat(path.dirname(marker))).mode & 0o077) !== 0) throw new Error("Nonce ledger directory must have private permissions");
  const markerContent = `${JSON.stringify({ schema: "bdsl-phrase-consumed-nonce/v1", domain: payload.domain, keyId: payload.keyId, approvalId: payload.approvalId, payloadSha256: sha256(canonicalize(payload)), consumedAt: new Date().toISOString() })}\n`;
  let handle;
  try { handle = await open(marker, "wx", 0o600); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error("Approval nonce was already consumed"); throw error; }
  // wx is the atomic one-time claim. Any interruption after creation permanently
  // burns this nonce; an incomplete marker is corruption and is never repaired.
  try { await handle.writeFile(markerContent); await handle.sync(); } finally { await handle.close(); }
  const nonceDirectoryHandle = await open(path.dirname(marker), "r");
  try { await nonceDirectoryHandle.sync(); } finally { await nonceDirectoryHandle.close(); }
  const auditPath = path.join(root, "authorization-audit.jsonl");
  // Audit failure is fail-closed for the operation, but the already durable marker
  // remains consumed. Recovery requires a fresh signed approval and nonce.
  await appendAuditEvent({ event: "nonce-consumed", domain: payload.domain, keyId: payload.keyId, approvalId: payload.approvalId, payloadSha256: sha256(canonicalize(payload)), nonceTokenSha256: tokenHash }, root);
  return { nonceTokenSha256: tokenHash, auditPath };
}

export async function assertApprovalNonceConsumed(payload: Approval, storageRoot = path.resolve("dataset/exports/phrase-v3/security")) {
  const root = path.resolve(storageRoot);
  if (await realpath(root) !== root) throw new Error("Nonce ledger root must not be symlinked");
  if (((await stat(root)).mode & 0o077) !== 0 || await realpath(path.join(root, "nonces")) !== path.join(root, "nonces") || ((await stat(path.join(root, "nonces"))).mode & 0o077) !== 0) throw new Error("Nonce ledger directories must have private permissions and no symlinks");
  const tokenHash = sha256(`${payload.domain}\0${payload.keyId}\0${payload.nonce}`), marker = path.join(root, "nonces", `${tokenHash}.json`);
  if (await realpath(marker) !== marker) throw new Error("Consumed nonce marker must not be symlinked");
  if (((await stat(marker)).mode & 0o077) !== 0) throw new Error("Consumed nonce marker must have private permissions");
  const markerInfo = await stat(marker);
  if (!markerInfo.isFile() || (markerInfo.mode & 0o077) !== 0) throw new Error("Consumed nonce marker must be a private regular file");
  const record = JSON.parse((await readFileNoFollow(marker, 16 * 1024)).toString("utf8"));
  if (!isObject(record) || record.schema !== "bdsl-phrase-consumed-nonce/v1" || record.domain !== payload.domain || record.keyId !== payload.keyId || record.approvalId !== payload.approvalId || record.payloadSha256 !== sha256(canonicalize(payload))) throw new Error("Approval nonce ledger record does not match its signed payload");
  return tokenHash;
}

export async function appendAuditEvent(entry: Record<string, unknown>, storageRoot = path.resolve("dataset/exports/phrase-v3/security")) {
  const root = path.resolve(storageRoot); await mkdir(root, { recursive: true, mode: 0o700 });
  if (await realpath(root) !== root) throw new Error("Authorization audit directory must not be symlinked");
  if (((await stat(root)).mode & 0o077) !== 0) throw new Error("Authorization audit directory must have private permissions");
  const auditPath = path.join(root, "authorization-audit.jsonl"), line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n";
  let flags = fsConstants.O_WRONLY | fsConstants.O_APPEND | fsConstants.O_CREAT;
  if (fsConstants.O_NOFOLLOW) flags |= fsConstants.O_NOFOLLOW;
  const auditHandle = await open(auditPath, flags, 0o600);
  try {
    const info = await auditHandle.stat();
    if (!info.isFile() || (info.mode & 0o077) !== 0) throw new Error("Authorization audit log must be a private regular file");
    await auditHandle.writeFile(line); await auditHandle.sync();
  } finally { await auditHandle.close(); }
}

