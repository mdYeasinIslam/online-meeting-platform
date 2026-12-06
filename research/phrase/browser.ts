import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type * as tf from "@tensorflow/tfjs";
import { readJSON, writeJSON } from "./data.ts";

export async function compareBrowser(directory: string) {
  const manifest = await readJSON(path.join(directory, "model.json")) as { modelTopology: object; weightsManifest: { weights: tf.io.WeightsManifestEntry[] }[] };
  const fixture = await readJSON(path.join(directory, "comparison.private.json")) as { input: number[][][]; expected: number[][]; tolerance: number };
  const weights = (await readFile(path.join(directory, "weights.bin"))).toString("base64");
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined) });
  try {
    const page = await browser.newPage();
    await page.setContent("<p>Private phrase export parity; no camera access.</p>");
    await page.addScriptTag({ path: "node_modules/@tensorflow/tfjs/dist/tf.min.js" });
    const actual = await page.evaluate(async ({ manifest, weights, fixture }) => {
      const runtime = (window as unknown as { tf: typeof tf }).tf;
      await runtime.setBackend("cpu"); await runtime.ready();
      const bytes = Uint8Array.from(atob(weights), n => n.charCodeAt(0));
      const model = await runtime.loadLayersModel(runtime.io.fromMemory({ modelTopology: manifest.modelTopology, weightSpecs: manifest.weightsManifest[0].weights, weightData: bytes.buffer }));
      try { return runtime.tidy(() => (model.predict(runtime.tensor3d(fixture.input)) as tf.Tensor).arraySync() as number[][]); }
      finally { model.dispose(); }
    }, { manifest, weights, fixture });
    if (actual.length !== fixture.expected.length || actual.some((r, i) => r.length !== fixture.expected[i].length)) throw new Error("Browser output shape mismatch");
    const maxDifference = Math.max(...actual.flatMap((r, i) => r.map((n, j) => Math.abs(n - fixture.expected[i][j]))));
    if (!Number.isFinite(maxDifference) || maxDifference > fixture.tolerance) throw new Error(`Browser prediction parity failed: ${maxDifference}`);
    const report = { passed: true, maxDifference, tolerance: fixture.tolerance, runtime: "Node CPU vs Chromium CPU", fixtures: "validation only; input already processed", deploymentApproved: false };
    await writeJSON(path.join(directory, "browser-parity.json"), report);
    return report;
  } finally { await browser.close(); }
}
