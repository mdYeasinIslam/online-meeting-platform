import { readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { APPROVED_PHRASE_MODEL as A } from "../experimental/approved-model-contract.ts";
import { validateTemplateModel, type TemplateModel } from "../experimental/templates.ts";
// Next replaces this direct expression at compilation. A production artifact
// remains locked even if next start receives a mistaken runtime NODE_ENV.
const PRODUCTION_BUILD = process.env.NODE_ENV === "production";
/** Distribution remains locked in production, regardless of environment flags. */
export function localDistributionAllowed(request: Request, env: NodeJS.ProcessEnv = process.env) {
  if (PRODUCTION_BUILD || env.NODE_ENV !== "development" || env.PHRASE_LOCAL_MODEL_LOADING !== "1" || env.PHRASE_LOOPBACK_BOUND !== "1") return false;
  const url = new URL(request.url), local = ["localhost", "127.0.0.1", "[::1]"];
  if (!local.includes(url.hostname) || request.headers.get("host") !== url.host) return false;
  const origin = request.headers.get("origin");
  return (!origin || origin === url.origin) && !["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site") ?? "");
}
export function minimizeInferenceModel(model: TemplateModel): TemplateModel {
  return { kind: model.kind, version: model.version, representation: model.representation, method: model.method, vocabularyVersion: model.vocabularyVersion, labels: model.labels,
    templates: model.templates.map((template, i) => ({ id: `t${String(i).padStart(3, "0")}`, label: template.label, values: template.values })),
    radii: model.radii, margin: model.margin, deployable: false, evaluation: "Private local inference; participant-derived templates." };
}
let pending: Promise<{ body: string; sha256: string }> | undefined;
export function localInferencePayload() {
  pending ??= (async () => {
    const bytes = await readFile(path.join(process.cwd(), "dataset/exports/phrase-v4/experiment-v1/application-model.private.json"));
    if (createHash("sha256").update(bytes).digest("hex") !== A.sourceSha256) throw new Error("Approved source integrity mismatch");
    const model = validateTemplateModel(JSON.parse(bytes.toString()));
    if (model.version !== A.version || model.representation !== A.representation || model.templates.length !== A.templates) throw new Error("Approved model compatibility mismatch");
    const body = JSON.stringify(minimizeInferenceModel(model));
    const sha256 = createHash("sha256").update(body).digest("hex");
    if (sha256 !== A.payloadSha256) throw new Error("Inference payload integrity mismatch");
    return { body, sha256 };
  })().catch(error => { pending = undefined; throw error; });
  return pending;
}
