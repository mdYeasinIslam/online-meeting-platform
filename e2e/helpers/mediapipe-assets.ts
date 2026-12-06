import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
/** Offline verification uses the actual installed pinned WASM/model bytes,
 * never mocked landmarks or prediction outputs. Production keeps its CDN URL. */
export async function localMediaPipeAssets(page: Page) {
  if (process.env.PHRASE_LOCAL_ASSETS !== "1") return;
  await page.route("https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/**", async route => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const contentType = name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".js") ? "application/javascript" : "application/octet-stream";
    try { await route.fulfill({ body: await readFile(path.join("node_modules/@mediapipe/hands", name)), contentType, headers: { "access-control-allow-origin": "*" } }); }
    catch { await route.abort("failed"); }
  });
}
