import { readFile } from "node:fs/promises";
import path from "node:path";
import { localDistributionAllowed } from "@/src/@modules/phrase-recognition/server/local-distribution";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const names = new Set(["hands.binarypb", "hands_solution_packed_assets.data", "hands_solution_packed_assets_loader.js", "hands_solution_simd_wasm_bin.data", "hands_solution_simd_wasm_bin.js", "hands_solution_simd_wasm_bin.wasm", "hands_solution_wasm_bin.js", "hands_solution_wasm_bin.wasm", "hand_landmark_full.tflite", "hand_landmark_lite.tflite"]);
export async function GET(request: Request, context: { params: Promise<{ asset: string[] }> }) {
  if (!localDistributionAllowed(request)) return new Response("Unavailable", { status: 404 });
  const { asset } = await context.params;
  if (asset.length !== 2 || asset[0] !== "0.4.1675469240" || !names.has(asset[1])) return new Response("Unavailable", { status: 404 });
  try {
    const metadata = JSON.parse(await readFile(path.join(process.cwd(), "node_modules/@mediapipe/hands/package.json"), "utf8"));
    if (metadata.version !== asset[0]) return new Response("Tracker asset version mismatch", { status: 503 });
    const bytes = await readFile(path.join(process.cwd(), "node_modules/@mediapipe/hands", asset[1]));
    return new Response(bytes, { headers: { "Content-Type": asset[1].endsWith(".wasm") ? "application/wasm" : asset[1].endsWith(".js") ? "application/javascript" : "application/octet-stream", "Cache-Control": "private, max-age=86400, immutable", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" } });
  } catch { return new Response("Pinned tracker asset unavailable", { status: 503 }); }
}
