import { chromium } from "@playwright/test";
import ts from "typescript";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { writeJSON } from "../phrase/data.ts";
const root = "dataset/exports/phrase-v4/experiment-v1";
const read = async (file: string) => JSON.parse(await readFile(root + "/" + file, "utf8"));
const source = "src/@modules/phrase-recognition/";
const compile = async (file: string) => ts.transpileModule(await readFile(source + file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const code = { preprocess: await compile("preprocess.ts"), features: await compile("experimental/features.ts"), templates: await compile("experimental/templates.ts") };
const model = await read("application-model.private.json"), fixture = await read("parity-fixtures.private.json");
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined) });
try {
  const page = await browser.newPage(); await page.setContent("<p>Private raw-feature and DTW browser parity</p>");
  const report = await page.evaluate(async ({ code, model, fixture }) => {
    const blob = (text: string) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    const pre = blob(code.preprocess), geo = blob(code.features.replaceAll("../preprocess.ts", pre));
    const templates = blob(code.templates.replaceAll("./features.ts", geo).replaceAll("../preprocess.ts", pre));
    try {
      const f = await import(/* webpackIgnore: true */ geo), t = await import(/* webpackIgnore: true */ templates);
      t.validateTemplateModel(model);
      let featureError = 0, distanceError = 0;
      const timings = [];
      for (const sample of fixture.fixtures) {
        const values = f.features(sample.frames, model.representation);
        featureError = Math.max(featureError, ...values.flatMap((r: number[], i: number) => r.map((n, j) => Math.abs(n - sample.expectedFeatures[i][j]))));
        const start = performance.now(), match = t.predictTemplates(values, model);
        timings.push(performance.now() - start);
        if (match.label !== sample.expected.label || match.accepted !== sample.expected.accepted) throw new Error("Browser prediction decision mismatch");
        distanceError = Math.max(distanceError, Math.abs(match.distance - sample.expected.distance));
      }
      if (featureError > 1e-6 || distanceError > 1e-8) throw new Error("Browser numeric parity failed");
      return { passed: true, featureError, distanceError, inputs: fixture.fixtures.length, browserInferenceMs: timings, scope: "Raw real training landmark sequences; exact shared preprocessing and DTW decisions. This is not independent/live recognition accuracy." };
    } finally { [pre, geo, templates].forEach(URL.revokeObjectURL); }
  }, { code, model, fixture });
  await writeJSON(process.argv[2] ?? root + "/browser-parity.json", report); console.info(report);
} finally { await browser.close(); }
