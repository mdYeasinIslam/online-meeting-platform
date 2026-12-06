import { APPROVED_PHRASE_MODEL as A } from "./approved-model-contract.ts";
import { validateTemplateModel } from "./templates.ts";
import { cacheMeetingModel, cachedMeetingModel } from "./meeting-runtime.ts";
export interface ModelLoadState { phase: "idle" | "loading" | "ready" | "unavailable" | "error"; message: string; version: string; timings: { fetchMs: number; integrityMs: number; validationMs: number; totalMs: number } | null; }
const initial: ModelLoadState = { phase: "idle", message: "Sign Language Mode is ready to prepare", version: "None", timings: null };
export async function digestModel(bytes: ArrayBuffer) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte => byte.toString(16).padStart(2, "0")).join(""); }
export class AutomaticPhraseModelLoader {
  private state: ModelLoadState = initial;
  private listeners = new Set<() => void>();
  private pending?: Promise<void>;
  private request: typeof fetch;
  constructor(request: typeof fetch = (...args) => fetch(...args)) { this.request = request; }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.state;
  private update(state: ModelLoadState) { this.state = state; this.listeners.forEach(listener => listener()); }
  prepare() {
    if (this.state.phase === "ready" && cachedMeetingModel()) return Promise.resolve();
    if (this.pending) return this.pending;
    this.update({ ...initial, phase: "loading", message: "Preparing Sign Language Mode…" });
    this.pending = this.load().finally(() => { this.pending = undefined; });
    return this.pending;
  }
  private async load() {
    const start = performance.now();
    try {
      const options = { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15000) } as const;
      const manifestResponse = await this.request(`${A.endpoint}?manifest=1`, options);
      if (manifestResponse.status === 404) { this.update({ ...initial, phase: "unavailable", message: "Sign Language Mode is unavailable on this server" }); return; }
      if (!manifestResponse.ok) throw new Error("Model configuration unavailable");
      const manifest = await manifestResponse.json();
      if (manifest.schemaVersion !== 1 || manifest.version !== A.version || manifest.sha256 !== A.payloadSha256 || manifest.representation !== A.representation || manifest.vocabularyVersion !== A.vocabularyVersion || JSON.stringify(manifest.shape) !== JSON.stringify(A.shape) || manifest.distribution !== "local-development-only") throw new Error("Model configuration is incompatible");
      const response = await this.request(`${A.endpoint}?version=${encodeURIComponent(A.version)}`, options);
      if (!response.ok) throw new Error("Approved model download failed");
      const bytes = await response.arrayBuffer();
      await this.install(bytes, start, performance.now() - start, A.payloadSha256);
    } catch (error) { this.update({ ...initial, phase: "error", message: `Sign Language Mode could not load: ${error instanceof Error ? error.message : "unknown error"}` }); }
  }
  private async install(bytes: ArrayBuffer, start: number, fetchMs: number, expected?: string) {
    if (bytes.byteLength > 25 * 1024 * 1024) throw new Error("Model exceeds 25 MiB");
    const hashStart = performance.now(), hash = await digestModel(bytes), integrityMs = performance.now() - hashStart;
    if (expected ? hash !== expected : (hash !== A.sourceSha256 && hash !== A.payloadSha256)) throw new Error("Model integrity verification failed");
    const validateStart = performance.now(), model = validateTemplateModel(JSON.parse(new TextDecoder().decode(bytes)));
    if (model.version !== A.version || model.representation !== A.representation || model.method !== "dtw" || model.templates.length !== A.templates) throw new Error("Model preprocessing compatibility mismatch");
    cacheMeetingModel(model);
    this.update({ phase: "ready", message: "Sign Language Mode ready", version: model.version, timings: { fetchMs, integrityMs, validationMs: performance.now() - validateStart, totalMs: performance.now() - start } });
  }
  async importFile(file: File) {
    if (this.pending || this.state.phase === "loading") return;
    const start = performance.now(); this.update({ ...initial, phase: "loading", message: "Validating private model…" });
    try { if (file.size > 25 * 1024 * 1024) throw new Error("Model exceeds 25 MiB"); await this.install(await file.arrayBuffer(), start, 0); }
    catch (error) { this.update({ ...initial, phase: "error", message: `Model import failed: ${error instanceof Error ? error.message : "unknown error"}` }); }
  }
}
export const automaticPhraseModel = new AutomaticPhraseModelLoader();
