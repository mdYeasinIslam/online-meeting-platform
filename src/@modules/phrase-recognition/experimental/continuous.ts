import type { PhraseFrame } from "../preprocess.ts";
import { frameMotion, PhraseSegmenter, type Segment } from "./segmenter.ts";
import type { Match } from "./templates.ts";
export interface PhrasePredictor { predict(frames: readonly PhraseFrame[]): Match; }
export function sequenceQuality(sequence: readonly PhraseFrame[]) {
  const spanMs = sequence.length > 1 ? sequence.at(-1)!.timestamp - sequence[0].timestamp : 0;
  const coverage = sequence.filter(frame => frame.hands.some(Boolean)).length / Math.max(1, sequence.length);
  const movement = sequence.reduce((sum, frame, i) => sum + frameMotion(sequence[i - 1], frame), 0) / Math.max(1, sequence.length);
  return { frames: sequence.length, spanMs, coverage, movement, fps: spanMs > 0 ? (sequence.length - 1) * 1000 / spanMs : 0 };
}
export function recognizePhraseSequence(engine: PhrasePredictor, sequence: readonly PhraseFrame[]) {
  const quality = sequenceQuality(sequence);
  if (quality.frames < 8 || quality.coverage < .6 || quality.spanMs < 400 || quality.movement < .05) throw new Error("No-hand, idle or insufficient sequence: no caption");
  return { quality, match: engine.predict(sequence) };
}
export interface ContinuousResult { segment: Segment; prediction?: ReturnType<typeof recognizePhraseSequence>; error?: string; }
/** Both demo and meeting use these exact boundaries, quality checks and inference. */
export class ContinuousPhrasePipeline {
  readonly segmenter: PhraseSegmenter;
  private engine: PhrasePredictor;
  constructor(engine: PhrasePredictor, quietMs = 550) { this.engine = engine; this.segmenter = new PhraseSegmenter(quietMs); }
  push(frame: PhraseFrame): ContinuousResult | null {
    const segment = this.segmenter.push(frame);
    if (!segment) return null;
    try { return { segment, prediction: recognizePhraseSequence(this.engine, segment.frames) }; }
    catch (error) { return { segment, error: error instanceof Error ? error.message : String(error) }; }
  }
  reset() { this.segmenter.reset(); }
}
