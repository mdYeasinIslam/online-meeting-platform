import { APPROVED_PHRASE_MODEL as A } from "@/src/@modules/phrase-recognition/experimental/approved-model-contract";
import { localDistributionAllowed, localInferencePayload } from "@/src/@modules/phrase-recognition/server/local-distribution";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
  if (!localDistributionAllowed(request)) return new Response("Recognition model unavailable", { status: 404, headers });
  if (new URL(request.url).searchParams.get("manifest") === "1") return Response.json({ schemaVersion: 1, version: A.version, sha256: A.payloadSha256, representation: A.representation, vocabularyVersion: A.vocabularyVersion, shape: A.shape, distribution: "local-development-only" }, { headers });
  try {
    const payload = await localInferencePayload();
    return new Response(payload.body, { headers: { ...headers, "Content-Type": "application/json", "Content-Length": String(Buffer.byteLength(payload.body)) } });
  } catch { return new Response("Approved local model unavailable or failed integrity verification", { status: 503, headers }); }
}
