import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { localMediaPipeAssets } from "./helpers/mediapipe-assets";
test.beforeEach(async ({ page }) => localMediaPipeAssets(page));

test("phrase demo initializes the actual GRU in Chromium without exposing reference landmarks", async ({ page, request }) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  let modelRequests = 0;
  page.on("request", request => { if (request.url().endsWith("/phrase-model/model.json")) modelRequests++; });
  await page.goto("/phrase-demo");
  await expect(page.getByRole("heading", { name: "Bangla Sign Language — Live Phrase Recognition" })).toBeVisible();
  await expect(page.getByTestId("phrase-model-status")).toHaveText("Ready", { timeout: 45000 });
  await expect(page.getByRole("button", { name: "Start Camera", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Start Recording", exact: true })).toBeDisabled();
  for (const phrase of ["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?", "আমি ভালো আছি"]) await expect(page.locator("li").filter({ hasText: phrase })).toBeVisible();
  expect(modelRequests).toBe(1);
  expect((await request.get("/phrase-model/reference.json")).status()).toBe(404);
  expect(failures).toEqual([]);
  await page.screenshot({ path: "/tmp/phrase-demo.png", fullPage: true });
  // Deliberately no mocked model, fake predictions, or claims about webcam accuracy.
});

test("private experimental import classifies actual local landmarks; expected label cannot change predictions", async ({ page }) => {
  test.skip(!existsSync("dataset/exports/phrase-v4/experiment-v1/application-model.private.json"), "Requires a locally trained private artifact; participant data is not committed.");
  const errors: string[] = [], uploads: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (r.method() === "POST") uploads.push(r.url()); });
  await page.goto("/phrase-demo");
  await page.getByLabel("Phrase model mode", { exact: true }).selectOption("experimental");
  await page.getByLabel("Private model files", { exact: true }).setInputFiles("dataset/exports/phrase-v4/experiment-v1/application-model.private.json");
  await expect(page.getByTestId("experimental-model-status")).toContainText("geometry-dtw");
  const fixtures = JSON.parse(await readFile("dataset/exports/phrase-v4/experiment-v1/parity-fixtures.private.json", "utf8"));
  await page.getByText("Optional local scoring and recording diagnostics", { exact: true }).click();
  await page.getByLabel("Expected phrase scoring only").selectOption("0");
  await page.getByLabel("Local landmark take", { exact: true }).setInputFiles({ name: "real-training-take.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ frames: fixtures.fixtures[0].frames })) });
  await expect(page.getByTestId("experimental-prediction")).toHaveText("হ্যালো");
  await expect(page.getByTestId("experimental-captions").locator("p")).toHaveCount(1);
  await page.getByLabel("Expected phrase scoring only").selectOption("5");
  await page.getByLabel("Local landmark take", { exact: true }).setInputFiles({ name: "same-take-different-score-label.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ frames: fixtures.fixtures[0].frames })) });
  await expect(page.getByTestId("experimental-prediction")).toHaveText("হ্যালো");
  await expect(page.getByTestId("experimental-test-summary")).toContainText("Scored 2; correct argmax 1; accepted 2; wrong accepted 1");
  const base = "dataset/exports/phrase-v3/run-v1/lstm/";
  await page.getByLabel("Private model files", { exact: true }).setInputFiles(["model.json", "weights.bin", "labels.json", "inference-contract.json"].map(f => base + f));
  await expect(page.getByTestId("experimental-model-status")).toContainText("Original evaluated run-v1");
  await page.getByLabel("Local landmark take", { exact: true }).setInputFiles({ name: "evaluated-model-take.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ frames: fixtures.fixtures[0].frames })) });
  await expect(page.getByText(/Inference:/)).toBeVisible();
  expect(uploads).toEqual([]); expect(errors).toEqual([]);
  await page.getByLabel("Phrase model mode", { exact: true }).selectOption("original");
  await expect(page.getByTestId("phrase-model-status")).toHaveText("Ready", { timeout: 45000 });
});

test("local signer clip runs through actual browser MediaPipe and GRU", async ({ page }) => {
  test.skip(process.env.PHRASE_VIDEO !== "1", "Opt in with PHRASE_VIDEO=1; requires local signer clip and MediaPipe CDN access.");
  test.setTimeout(120000);
  page.on("pageerror", error => console.warn("Browser page error:", error.message));
  page.on("console", entry => { if (entry.type() === "error") console.warn("Browser error:", entry.text()); });
  await page.goto("/phrase-demo");
  await expect(page.getByTestId("phrase-model-status")).toHaveText("Ready", { timeout: 45000 });
  await page.getByLabel("Input source", { exact: true }).selectOption("video");
  await page.getByLabel("Local video file", { exact: true }).setInputFiles("phrase-pilot/clips/good_morning.mp4");
  await page.getByRole("button", { name: "Start Video", exact: true }).click();
  await expect(page.getByRole("button", { name: "Start Recording", exact: true })).toBeEnabled({ timeout: 60000 });
  await page.getByRole("button", { name: "Start Recording", exact: true }).click();
  await expect.poll(async () => Number(await page.getByTestId("phrase-raw-hands").textContent()), { timeout: 15000 }).toBeGreaterThan(0);
  const overlay = page.getByTestId("phrase-hand-overlay");
  await expect(overlay).toHaveClass(/-scale-x-100/);
  await expect(page.getByText(/Prediction confidence:/)).toBeVisible({ timeout: 30000 });
  await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  await page.screenshot({ path: "/tmp/phrase-video-result.png", fullPage: true });
  console.info("Real-clip browser result:", await page.getByText(/Prediction confidence:/).textContent());
  // This checks execution, not independent recognition accuracy or live webcam quality.
});

test("experimental local signer video uses actual MediaPipe and private templates", async ({ page }) => {
  test.skip(!existsSync("dataset/exports/phrase-v4/experiment-v1/application-model.private.json"), "Requires a locally trained private artifact.");
  test.skip(process.env.PHRASE_VIDEO !== "1", "Requires local video and MediaPipe assets; classification is diagnostic, not accuracy evidence.");
  test.setTimeout(120000);
  await page.goto("/phrase-demo");
  await page.getByLabel("Phrase model mode", { exact: true }).selectOption("experimental");
  await page.getByLabel("Private model files", { exact: true }).setInputFiles("dataset/exports/phrase-v4/experiment-v1/application-model.private.json");
  await expect(page.getByTestId("experimental-model-status")).toContainText("geometry-dtw");
  await page.getByLabel("Experimental input source").selectOption("video");
  await page.getByLabel("Experimental local video", { exact: true }).setInputFiles("phrase-pilot/clips/good_morning.mp4");
  await page.getByRole("button", { name: "Start Experimental Camera / Video", exact: true }).click();
  await expect(page.getByTestId("experimental-source-state")).toHaveText("Running", { timeout: 60000 });
  await page.getByRole("button", { name: "Start Controlled Recording", exact: true }).click();
  await expect(page.getByTestId("experimental-quality")).not.toHaveText("No sequence", { timeout: 60000 });
  console.info("Experimental real-video diagnostic:", await page.getByTestId("experimental-quality").textContent(), await page.getByTestId("experimental-status").textContent());
  console.info("Expected from filename: শুভ সকাল; actual output:", await page.getByTestId("experimental-prediction").count() ? await page.getByTestId("experimental-prediction").textContent() : "No prediction; sequence rejected");
  // End-to-end execution only: the clip trained the original pilot model;
  // independence from new JSON recordings is not established. No correctness assertion.
});

test("experimental continuous camera rejects empty frames and releases camera on mode switch", async ({ page }) => {
  test.skip(!existsSync("dataset/exports/phrase-v4/experiment-v1/application-model.private.json"), "Requires a locally trained private artifact.");
  test.skip(process.env.COLLECTION_CAMERA !== "1", "Opt-in synthetic no-hand camera lifecycle test");
  test.setTimeout(120000);
  await page.goto("/phrase-demo");
  await page.getByLabel("Phrase model mode", { exact: true }).selectOption("experimental");
  await page.getByLabel("Private model files", { exact: true }).setInputFiles("dataset/exports/phrase-v4/experiment-v1/application-model.private.json");
  await expect(page.getByTestId("experimental-model-status")).toContainText("geometry-dtw");
  await page.getByLabel("Experimental recognition mode").selectOption("continuous");
  await page.getByRole("button", { name: "Start Experimental Camera / Video", exact: true }).click();
  await expect(page.getByTestId("experimental-source-state")).toHaveText("Running", { timeout: 60000 });
  await expect(page.getByTestId("experimental-status")).toContainText("No hands", { timeout: 30000 });
  await expect(page.getByTestId("experimental-captions").locator("p")).toHaveCount(0);
  await page.evaluate(() => { const v = document.querySelector('video[aria-label="Experimental mirrored camera"]') as HTMLVideoElement; (window as unknown as { privateTestTracks: MediaStreamTrack[] }).privateTestTracks = (v.srcObject as MediaStream).getTracks(); });
  await page.getByLabel("Phrase model mode", { exact: true }).selectOption("original");
  await expect.poll(() => page.evaluate(() => (window as unknown as { privateTestTracks: MediaStreamTrack[] }).privateTestTracks.every(t => t.readyState === "ended"))).toBe(true);
});
