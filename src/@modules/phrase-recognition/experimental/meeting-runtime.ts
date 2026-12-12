import type { PhraseFrame } from "../preprocess.ts";
import { ContinuousPhrasePipeline, type PhrasePredictor } from "./continuous.ts";
import { templateEngine } from "./template-engine.ts";
import { validateTemplateModel, type Match, type TemplateModel } from "./templates.ts";
import type { CaptionSubmission } from "../../captions/types.ts";
export { APPROVED_PHRASE_MODEL } from "./approved-model-contract.ts";
import { APPROVED_PHRASE_MODEL } from "./approved-model-contract.ts";
export const PHRASE_MODEL_VERSION = APPROVED_PHRASE_MODEL.version;
export const SUPPORTED_MEETING_PHRASES = ["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?", "আমি ভালো আছি", "শুভ অপরাহ্ণ"] as const;
export type CaptionDeliveryTiming = { persistenceMs?: number; persistencePending?: boolean; liveKitMs: number };
/** Validate generated output, never substitute a prediction or filter static/chat. */
export function isSupportedPhraseMatch(match: Match) {
  return match.accepted && Number.isInteger(match.label) && match.label >= 0 && match.label < 6 && match.bangla === SUPPORTED_MEETING_PHRASES[match.label] && [match.confidence, match.distance, match.margin].every(Number.isFinite);
}
let cachedModel: TemplateModel | undefined;
export function cachedMeetingModel() { return cachedModel; }
export function cacheMeetingModel(model: TemplateModel) {
  if (model.version !== PHRASE_MODEL_VERSION || model.representation !== "phrase-geometry-motion-v1" || model.method !== "dtw") throw new Error("Choose the approved Phase 4 geometry DTW application model");
  cachedModel = validateTemplateModel(model);
}
export function localMeetingExperiment() {
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS === "1" && typeof window !== "undefined" && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
}
export class MeetingPhraseRuntime {
  readonly pipeline: ContinuousPhrasePipeline;
  private active = true;
  private sent: number[] = [];
  private publishQueue: Promise<void> = Promise.resolve();
  private queuedPublishes = 0;
  private resultSerial = 0;
  private publish: (caption: CaptionSubmission) => Promise<void | CaptionDeliveryTiming>;
  private status: (text: string) => void;
  private lastMatch?: Match;
  private lastAccepted = "";
  private lastReason = "";
  private rejectedFeedback = false;
  private lastSequence = { frames: 0, spanMs: 0 };
  private publication = "No caption published";
  constructor(engine: PhrasePredictor | TemplateModel, publish: (caption: CaptionSubmission) => Promise<void | CaptionDeliveryTiming>, status: (text: string) => void, quietMs = 300) {
    this.publish = publish; this.status = status;
    this.pipeline = new ContinuousPhrasePipeline("predict" in engine ? engine : templateEngine(engine), quietMs);
  }
  snapshot() {
    const segmenter = this.pipeline.segmenter;
    return { segmentation: segmenter.state, frames: segmenter.frameCount, durationMs: segmenter.durationMs, reason: this.lastReason || segmenter.reason, lastFrames: this.lastSequence.frames, lastDurationMs: this.lastSequence.spanMs, topPhrase: this.lastMatch?.bangla ?? "None", evidence: this.lastMatch?.confidence, margin: this.lastMatch?.margin, accepted: this.lastMatch?.accepted ?? false, lastAccepted: this.lastAccepted || "None", publication: this.publication };
  }
  stop() { this.active = false; this.pipeline.reset(); this.publication = "Stopped"; }
  async frame(frame: PhraseFrame) {
    if (!this.active) return;
    const completed = this.pipeline.push(frame);
    if (!completed) {
      if (this.rejectedFeedback && ["waiting", "capturing"].includes(this.pipeline.segmenter.state)) {
        this.rejectedFeedback = false;
        this.status("Listening for complete phrases; captions send automatically");
      }
      return;
    }
    const resultSerial = ++this.resultSerial;
    if (completed.error || !completed.prediction) { this.lastMatch = undefined; this.lastReason = completed.error ?? "Sequence rejected"; this.publication = "Rejected; no caption"; this.rejectedFeedback = true; this.status("Sign not recognized. Please try again."); return; }
    const match = completed.prediction.match; this.lastMatch = match; this.lastReason = match.reason; this.lastSequence = completed.prediction.quality;
    if (!isSupportedPhraseMatch(match)) {
      this.lastReason = match.accepted ? "Invalid phrase output contract" : match.reason;
      this.publication = "Rejected; no caption"; this.rejectedFeedback = true;
      const hasCandidate = typeof match.bangla === "string" && Number.isFinite(match.confidence);
      this.status(hasCandidate
        ? `Not sent · Top: ${match.bangla} (${(match.confidence * 100).toFixed(0)}%, margin ${Number.isFinite(match.margin) ? match.margin.toFixed(2) : "n/a"}) — ${this.lastReason}`
        : "Sign not recognized. Please try again.");
      return;
    }
    const now = Date.now(); this.sent = this.sent.filter(time => now - time < 10000);
    if (this.sent.length >= 5) { this.status("Caption rate limit: pause before signing again"); return; }
    if (this.queuedPublishes >= 5) { this.status("Caption delivery queue is full; wait for pending captions"); return; }
    if (!this.active) return;
    this.sent.push(now); this.queuedPublishes++; this.lastAccepted = match.bangla;
    this.publication = this.queuedPublishes > 1 ? "Queued for publication" : "Publishing";
    if (resultSerial === this.resultSerial) this.status(this.queuedPublishes > 1 ? `Queued ${match.bangla}; earlier caption is sending` : `Sending ${match.bangla}…`);

    this.publishQueue = this.publishQueue.then(async () => {
      try {
        if (!this.active) return;
        if (resultSerial === this.resultSerial) this.publication = "Publishing";
        const beforeSend = performance.now();
        const timing = await this.publish({ id: crypto.randomUUID(), source: "sign", text: match.bangla, timestamp: now });
        if (this.active && resultSerial === this.resultSerial) {
          this.publication = "Published";
          const persistenceText = timing?.persistencePending ? " · persistence saving in background" : timing?.persistenceMs !== undefined ? ` · persistence ${timing.persistenceMs.toFixed(1)} ms` : "";
          const timingText = timing ? ` · LiveKit ${timing.liveKitMs.toFixed(1)} ms${persistenceText}` : "";
          this.status(`Sent ${match.bangla} · end evidence ${Math.round(completed.segment.endedAt - completed.segment.lastMotionAt)} ms · inference ${match.latencyMs.toFixed(1)} ms · publish ${(performance.now() - beforeSend).toFixed(1)} ms${timingText}`);
        }
      } catch (error) {
        if (this.active && resultSerial === this.resultSerial) {
          this.publication = "Failed; no automatic retry";
          this.status(`Caption error: ${error instanceof Error ? error.message : "unknown"}`);
        }
      } finally {
        this.queuedPublishes--;
        if (this.active && this.queuedPublishes > 0) this.publication = "Queued for publication";
      }
    });
    // The queue owns delivery ordering; recognition can continue while network
    // persistence and reliable LiveKit publication complete.
  }
}
