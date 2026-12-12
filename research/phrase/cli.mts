import path from "node:path";
import { pathToFileURL } from "node:url";
import { auditDataset } from "../../scripts/phrase-audit.mts";
import { hash, prepareData, privateDirectory, readJSON, writeJSON, type Plan, type Resolution } from "./data.ts";
import { DEFAULT_CONFIG, TRAINING_IMPLEMENTATION_FILES, trainAuthorizedView } from "./train.ts";
import { codeIdentity } from "./authorization.ts";
import { createTrainValidationView } from "./view.ts";

export async function main(args: string[]) {
  const [command, ...values] = args;
  if (command === "plan") {
    const [root = "dataset/phrase-training"] = values;
    const audit = await auditDataset(root);
    const base = path.resolve("dataset/reports");
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(base, { recursive: true, mode: 0o700 });
    // Exclusive creation prevents overwriting a user's confirmed decisions.
    const templates = {
      "phrase-v3-resolution.template.json": { sourceManifestSha256: audit.sourceManifestSha256, confirmedBy: "", choices: audit.conflicts.map(c => ({ id: c.occurrences[0].id, keepFile: null, availableSources: c.occurrences })) },
      "phrase-v3-plan.template.json": { sourceManifestSha256: audit.sourceManifestSha256, validationUnit: "participant", splits: { train: [], validation: [], test: [] } },
      "phrase-v3-config.template.json": DEFAULT_CONFIG,
    };
    for (const [name, value] of Object.entries(templates)) {
      try { await writeFile(path.join(base, name), JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    }
    console.info(JSON.stringify({ auditStatus: audit.status, sourceManifestSha256: audit.sourceManifestSha256, templates: Object.keys(templates), instruction: "Templates are incomplete. Confirm signer attribution and predeclare split selectors; do not train before audit approval." }, null, 2));
    return;
  }
  if (command === "prepare") {
    const [root, planFile, resolutionFile, output] = values;
    if (!root || !planFile || !resolutionFile || !output) throw new Error("prepare <source-directory> <plan.json> <resolution.json|none> <private-versioned-output>");
    const prepared = await prepareData(root, await readJSON(planFile) as Plan, resolutionFile === "none" ? null : await readJSON(resolutionFile) as Resolution);
    const directory = await privateDirectory(output);
    await writeJSON(path.join(directory, "prepared.json"), prepared);
    await writeJSON(path.join(directory, "manifest.json"), { preparedSha256: hash(prepared), sourceManifestSha256: prepared.sourceManifestSha256, coverage: prepared.coverage, warnings: prepared.warnings });
    console.info(JSON.stringify({ directory, preparedSha256: hash(prepared), instruction: "Review the manifest and approve this exact prepared hash before train." }, null, 2));
    return;
  }
  if (command === "view") {
    const [output] = values;
    if (!output) throw new Error("view <new-private-versioned-output-directory>");
    console.info(JSON.stringify(await createTrainValidationView(output), null, 2));
    return;
  }
  if (command === "training-identity") {
    console.info(JSON.stringify({ config: DEFAULT_CONFIG, trainingConfigSha256: hash(DEFAULT_CONFIG), implementationFiles: TRAINING_IMPLEMENTATION_FILES, trainingImplementationSha256: await codeIdentity([...TRAINING_IMPLEMENTATION_FILES]) }, null, 2));
    return;
  }
  if (command === "train") {
    const [view, output, approval] = values;
    if (!view || !output || !approval) throw new Error("train <train-validation-view-directory> <new-private-run-directory> <signed-approval.json>");
    console.info(await trainAuthorizedView(view, output, approval));
    return;
  }
  if (command === "evaluate") {
    const [run, approval] = values;
    if (!run || !approval) throw new Error("evaluate <completed-private-run-directory> <independent-phase7-approval.json>");
    const { evaluateSelectedModel } = await import("./evaluate-selected.mts");
    console.info(await evaluateSelectedModel(run, approval));
    return;
  }
  if (command === "compare-browser") {
    const [directory] = values;
    if (!directory || !path.resolve(directory).startsWith(path.resolve("dataset/exports/phrase-v3") + path.sep)) throw new Error("compare-browser requires a private phrase export directory");
    const { compareBrowser } = await import("./browser.ts");
    console.info(await compareBrowser(directory)); return;
  }
  throw new Error("Commands: plan [source-directory] | prepare <source> <plan.json> <resolution.json|none> <output> | view <new-private-output> | training-identity | train <train-validation-view> <new-private-run> <signed-phase6-approval> | evaluate <completed-run> <signed-phase7-approval> | compare-browser <selected-model-directory>");
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
