import { createHash, createPublicKey } from "node:crypto";

export const AUTH_DOMAIN_PREFIX = "BDSL-PHRASE-AUTH\0v1\0";
export type Phase6Approval = {
  schema: "bdsl-phrase-approval/v1"; domain: "BDSL-PHRASE-PHASE6-TRAINING";
  approvalId: string; keyId: string; issuedAt: string; expiresAt: string; nonce: string; operation: "train";
  freeze: { path: string; sha256: string };
  trainValidationView: { path: string; manifestSha256: string; contentSha256: string };
  trainingConfigSha256: string; trainingImplementationSha256: string; outputRunId: string;
};
export type Phase7Approval = {
  schema: "bdsl-phrase-approval/v1"; domain: "BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION";
  approvalId: string; keyId: string; issuedAt: string; expiresAt: string; nonce: string; operation: "evaluate-selected-model";
  freeze: { path: string; sha256: string };
  run: { runId: string; runManifestSha256: string; selectionManifestSha256: string };
  selectedModel: { architecture: "baseline" | "gru" | "lstm"; modelJsonSha256: string; weightsSha256: string; inferenceContractSha256: string };
  evaluationImplementationSha256: string; outputEvaluationId: string;
};
export type Approval = Phase6Approval | Phase7Approval;
export type ApprovalDomain = Approval["domain"];
export type TrustedRegistry = {
  schema: "bdsl-phrase-trusted-keys/v1";
  keys: { keyId: string; publicKeySpkiBase64: string; domains: ApprovalDomain[]; notBefore: string; notAfter: string }[];
  revoked: { keyId: string; effectiveAt: string; reason: string }[];
};
export type ApprovalEnvelope = { payload: Approval; signature: string };

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;
const exact = (x: Record<string, unknown>, keys: string[]) => Object.keys(x).sort().join("\0") === [...keys].sort().join("\0");
const HASH = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const timestamp = (x: unknown): x is string => {
  if (typeof x !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(x)) return false;
  const normalized = x.replace(/(?:\.(\d{1,3}))?Z$/, (_match, fraction: string | undefined) => `.${(fraction ?? "").padEnd(3, "0")}Z`);
  return Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === normalized;
};
const id = (x: unknown): x is string => typeof x === "string" && ID.test(x);
const hash = (x: unknown): x is string => typeof x === "string" && HASH.test(x);
const str = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 512;
const DOMAINS: ApprovalDomain[] = ["BDSL-PHRASE-PHASE6-TRAINING", "BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION"];

function rejectLoneSurrogates(value: string) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) { const next = value.charCodeAt(i + 1); if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Error("Canonical JSON forbids lone surrogates"); i++; }
    else if (code >= 0xdc00 && code <= 0xdfff) throw new Error("Canonical JSON forbids lone surrogates");
  }
}

/** RFC 8785-compatible canonical JSON for JSON values represented by ECMAScript. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") { if (typeof value === "string") rejectLoneSurrogates(value); return JSON.stringify(value)!; }
  if (typeof value === "number") { if (!Number.isFinite(value)) throw new Error("Canonical JSON forbids non-finite numbers"); return JSON.stringify(value)!; }
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (isObject(value)) { const keys = Object.keys(value).sort(); return `{${keys.map(k => { rejectLoneSurrogates(k); return `${JSON.stringify(k)}:${canonicalize(value[k])}`; }).join(",")}}`; }
  throw new Error("Approval contains a non-JSON value");
}

export function deriveKeyIdFromSpkiDer(spkiDer: Uint8Array): string {
  return `ed25519-sha256-${createHash("sha256").update(spkiDer).digest("hex")}`;
}

export function decodeCanonicalEd25519Spki(publicKeySpkiBase64: unknown): { der: Buffer; keyId: string } {
  if (typeof publicKeySpkiBase64 !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(publicKeySpkiBase64)) throw new Error("Public key must be canonical padded base64 SPKI");
  const der = Buffer.from(publicKeySpkiBase64, "base64");
  if (!der.length || der.toString("base64") !== publicKeySpkiBase64) throw new Error("Public key must be canonical padded base64 SPKI");
  let publicKey;
  try { publicKey = createPublicKey({ key: der, format: "der", type: "spki" }); } catch { throw new Error("Invalid registered Ed25519 public key"); }
  if (publicKey.asymmetricKeyType !== "ed25519") throw new Error("Approval key must use Ed25519");
  const canonicalDer = publicKey.export({ format: "der", type: "spki" });
  if (!Buffer.from(canonicalDer).equals(der)) throw new Error("Public key SPKI must use canonical DER encoding");
  return { der, keyId: deriveKeyIdFromSpkiDer(der) };
}

export function validateApprovalPayload(value: unknown): asserts value is Approval {
  if (!isObject(value)) throw new Error("Approval payload must be an object");
  const common = ["schema", "domain", "approvalId", "keyId", "issuedAt", "expiresAt", "nonce", "operation", "freeze"];
  const p6 = [...common, "trainValidationView", "trainingConfigSha256", "trainingImplementationSha256", "outputRunId"].sort();
  const p7 = [...common, "run", "selectedModel", "evaluationImplementationSha256", "outputEvaluationId"].sort();
  if (value.schema !== "bdsl-phrase-approval/v1" || !id(value.approvalId) || !id(value.keyId) || !timestamp(value.issuedAt) || !timestamp(value.expiresAt) || Date.parse(value.expiresAt) <= Date.parse(value.issuedAt)) throw new Error("Invalid approval metadata");
  if (typeof value.nonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value.nonce) || Buffer.from(value.nonce, "base64url").length !== 32 || Buffer.from(value.nonce, "base64url").toString("base64url") !== value.nonce) throw new Error("Approval nonce must encode 32 random bytes canonically");
  if (!isObject(value.freeze) || !exact(value.freeze, ["path", "sha256"]) || !str(value.freeze.path) || !hash(value.freeze.sha256)) throw new Error("Invalid freeze binding");
  if (value.domain === "BDSL-PHRASE-PHASE6-TRAINING") {
    if (!exact(value, p6) || value.operation !== "train" || !isObject(value.trainValidationView) || !exact(value.trainValidationView, ["path", "manifestSha256", "contentSha256"]) || !str(value.trainValidationView.path) || !hash(value.trainValidationView.manifestSha256) || !hash(value.trainValidationView.contentSha256) || !hash(value.trainingConfigSha256) || !hash(value.trainingImplementationSha256) || !id(value.outputRunId)) throw new Error("Invalid Phase 6 training approval scope");
  } else if (value.domain === "BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION") {
    if (!exact(value, p7) || value.operation !== "evaluate-selected-model" || !isObject(value.run) || !exact(value.run, ["runId", "runManifestSha256", "selectionManifestSha256"]) || !id(value.run.runId) || !hash(value.run.runManifestSha256) || !hash(value.run.selectionManifestSha256) || !isObject(value.selectedModel) || !exact(value.selectedModel, ["architecture", "modelJsonSha256", "weightsSha256", "inferenceContractSha256"]) || !["baseline", "gru", "lstm"].includes(String(value.selectedModel.architecture)) || !hash(value.selectedModel.modelJsonSha256) || !hash(value.selectedModel.weightsSha256) || !hash(value.selectedModel.inferenceContractSha256) || !hash(value.evaluationImplementationSha256) || !id(value.outputEvaluationId)) throw new Error("Invalid Phase 7 evaluation approval scope");
  } else throw new Error("Unknown approval domain");
  if (Date.parse(value.expiresAt) - Date.parse(value.issuedAt) > 7 * 24 * 60 * 60 * 1000) throw new Error("Approval lifetime exceeds seven days");
}

export function validateApprovalEnvelope(raw: string): ApprovalEnvelope {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error("Approval envelope is not valid JSON"); }
  if (!isObject(value) || !exact(value, ["payload", "signature"]) || typeof value.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(value.signature)) throw new Error("Invalid approval envelope");
  validateApprovalPayload(value.payload);
  if (canonicalize(value) !== raw) throw new Error("Approval envelope must be canonical JSON without trailing newline");
  return value as ApprovalEnvelope;
}

export function validateTrustedRegistry(value: unknown): asserts value is TrustedRegistry {
  if (!isObject(value) || !exact(value, ["schema", "keys", "revoked"]) || value.schema !== "bdsl-phrase-trusted-keys/v1" || !Array.isArray(value.keys) || !Array.isArray(value.revoked)) throw new Error("Invalid trusted-key registry");
  const ids = new Set<string>();
  for (const key of value.keys) {
    if (!isObject(key) || !exact(key, ["keyId", "publicKeySpkiBase64", "domains", "notBefore", "notAfter"]) || !id(key.keyId) || ids.has(key.keyId) || !Array.isArray(key.domains) || key.domains.length !== 1 || !DOMAINS.includes(key.domains[0]) || !timestamp(key.notBefore) || !timestamp(key.notAfter) || Date.parse(key.notAfter) <= Date.parse(key.notBefore)) throw new Error("Invalid trusted-key entry or non-exclusive domain role");
    const { keyId } = decodeCanonicalEd25519Spki(key.publicKeySpkiBase64);
    if (key.keyId !== keyId) throw new Error("Trusted key ID does not match its Ed25519 SPKI fingerprint");
    ids.add(key.keyId);
  }
  const revokedIds = new Set<string>();
  for (const entry of value.revoked) {
    if (!isObject(entry) || !exact(entry, ["keyId", "effectiveAt", "reason"]) || !id(entry.keyId) || !timestamp(entry.effectiveAt) || !str(entry.reason) || revokedIds.has(entry.keyId)) throw new Error("Invalid or duplicate key revocation entry");
    revokedIds.add(entry.keyId);
  }
}
