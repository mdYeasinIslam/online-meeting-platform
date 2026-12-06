import type { PhraseFrame } from "../preprocess.ts";
import { palmSize } from "./features.ts";
export type SegmentState = "waiting" | "capturing" | "settling" | "rearming";
export interface Segment { id: number; frames: PhraseFrame[]; endedAt: number; lastMotionAt: number; reason: string; }
export function frameMotion(previous: PhraseFrame | undefined, current: PhraseFrame) {
  if (!previous) return 0;
  const scale = (palmSize(current) + palmSize(previous)) / 2;
  if (scale < 1e-5) return 0;
  const dt = (current.timestamp - previous.timestamp) / 1000;
  if (dt <= 0 || dt > 0.3) return 0;
  let sum = 0, points = 0;
  for (let slot = 0; slot < 2; slot++) {
    const a = previous.hands[slot], b = current.hands[slot];
    if (!a || !b) { if (a || b) { sum += 1; points++; } continue; }
    for (const i of [0, 4, 8, 12, 16, 20]) { sum += Math.hypot(b[i].x - a[i].x, b[i].y - a[i].y, (b[i].z - a[i].z) * 0.5) / scale / dt; points++; }
  }
  return points ? sum / points : 0;
}
/** Motion boundaries are engineering pilot heuristics, not learned sign boundaries.
 * No prediction while idle; each completed movement receives one unique event ID.
 * A new movement after a pause can emit the same label intentionally. */
export class PhraseSegmenter {
  private readonly quietMs: number;
  constructor(quietMs = 550) {
    this.quietMs = quietMs;
    if (quietMs < 300 || quietMs > 600) throw new Error("End evidence must be 300–600 ms");
  }
  state: SegmentState = "waiting";
  motion = 0; reason = "Waiting for hand movement";
  private previous?: PhraseFrame;
  private preRoll: PhraseFrame[] = [];
  private frames: PhraseFrame[] = [];
  private onset = 0; private lastMotion = 0; private quietSince = 0; private activeFrames = 0; private serial = 0;
  reset() { this.state = "waiting"; this.previous = undefined; this.preRoll = []; this.frames = []; this.onset = this.lastMotion = this.quietSince = this.activeFrames = 0; this.motion = 0; this.reason = "Waiting for hand movement"; }
  push(frame: PhraseFrame): Segment | null {
    if (this.previous && frame.timestamp <= this.previous.timestamp) return null;
    if (this.previous && frame.timestamp - this.previous.timestamp > 350) { this.reset(); this.reason = "Capture gap: sequence discarded"; }
    const hasHands = frame.hands.some(Boolean);
    this.motion = frameMotion(this.previous, frame); this.previous = frame;
    const active = hasHands && this.motion > 0.65;
    this.preRoll.push(frame); this.preRoll = this.preRoll.filter(f => frame.timestamp - f.timestamp <= 350);
    if (this.state === "rearming") {
      if (!active) { if (!this.quietSince) this.quietSince = frame.timestamp; if (frame.timestamp - this.quietSince >= 250) { this.state = "waiting"; this.onset = 0; } }
      else this.quietSince = 0;
      return null;
    }
    if (this.state === "waiting") {
      if (!active) { this.onset = 0; this.reason = hasHands ? "Idle hands: no caption" : "No hands: no caption"; return null; }
      if (!this.onset) this.onset = frame.timestamp;
      if (frame.timestamp - this.onset < 120) return null;
      this.frames = [...this.preRoll]; this.lastMotion = frame.timestamp; this.activeFrames = 1; this.state = "capturing"; this.reason = "Capturing movement";
      return null;
    }
    this.frames.push(frame);
    if (active) { this.lastMotion = frame.timestamp; this.activeFrames++; this.state = "capturing"; }
    else this.state = "settling";
    const duration = frame.timestamp - this.frames[0].timestamp;
    if (duration > 8000 || this.frames.length > 160) { this.frames = []; this.state = "rearming"; this.quietSince = 0; this.reason = "Movement too long; pause before the next phrase"; return null; }
    if (frame.timestamp - this.lastMotion >= (hasHands ? this.quietMs : 300)) {
      // Trim missing-hand tail, retaining a brief natural hand hold for classification.
      const frames = this.frames.filter(f => f.timestamp <= this.lastMotion + 200 && f.timestamp >= this.frames[0].timestamp);
      this.frames = []; this.state = "rearming"; this.quietSince = frame.timestamp;
      if (duration < 850 || this.activeFrames < 4 || frames.length < 8) { this.reason = "Movement too short; ignored"; return null; }
      this.reason = "Movement complete; waiting for a fresh movement";
      return { id: ++this.serial, frames, endedAt: frame.timestamp, lastMotionAt: this.lastMotion, reason: "motion-ended" };
    }
    return null;
  }
  get durationMs() { return this.frames.length > 1 ? this.frames.at(-1)!.timestamp - this.frames[0].timestamp : 0; }
  get frameCount() { return this.frames.length; }
}
