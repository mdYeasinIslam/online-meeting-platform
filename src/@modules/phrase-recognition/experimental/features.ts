import { preprocessPhrase, type PhraseFrame, type Point } from "../preprocess.ts";
export const GEOMETRY_VERSION = "phrase-geometry-motion-v1" as const;
export type Representation = "phrase-frame-index-v1" | typeof GEOMETRY_VERSION;
export const FEATURES = 143;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.5);
export function palmSize(frame: PhraseFrame) {
  const sizes = frame.hands.flatMap(h => h ? [distance(h[0], h[9])] : []).filter(n => n > 1e-5);
  return sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 0;
}
/** Separate contract: measured-time interpolation; directional wrist-relative
 * geometry, own-start wrist trajectories, relative hands, temporal displacement.
 * Input remains unmirrored, physical left then right. Never renormalizes v1 values. */
export function geometryFeatures(frames: readonly PhraseFrame[]): number[][] {
  // Reuse strict finite/raw/coverage/gap checks, without consuming its transformed values.
  preprocessPhrase(frames);
  const sizes = frames.map(palmSize).filter(n => n > 1e-5).sort((a, b) => a - b);
  if (!sizes.length) throw new Error("No reliable palm scale");
  const scale = sizes[Math.floor(sizes.length / 2)];
  const starts = [0, 1].map(slot => frames.find(f => f.hands[slot])?.hands[slot]?.[0]);
  let cursor = 0;
  const span = frames.at(-1)!.timestamp - frames[0].timestamp;
  const sampled = Array.from({ length: 32 }, (_, i): PhraseFrame => {
    const timestamp = frames[0].timestamp + span * i / 31;
    while (cursor + 1 < frames.length && frames[cursor + 1].timestamp < timestamp) cursor++;
    const a = frames[cursor], b = frames[Math.min(cursor + 1, frames.length - 1)];
    const w = b.timestamp === a.timestamp ? 0 : (timestamp - a.timestamp) / (b.timestamp - a.timestamp);
    return { timestamp, hands: [0, 1].map(slot => {
      if (Math.abs(timestamp - a.timestamp) < 1e-5) return a.hands[slot];
      if (Math.abs(timestamp - b.timestamp) < 1e-5) return b.hands[slot];
      const x = a.hands[slot], y = b.hands[slot];
      if (!x || !y || b.timestamp - a.timestamp > 250) return null;
      return x.map((p, j) => ({ x: p.x * (1 - w) + y[j].x * w, y: p.y * (1 - w) + y[j].y * w, z: p.z * (1 - w) + y[j].z * w }));
    }) as PhraseFrame["hands"] };
  });
  const axes = ["x", "y", "z"] as const;
  const result = sampled.map((frame, i) => {
    const row = Array<number>(FEATURES).fill(0);
    for (let slot = 0; slot < 2; slot++) {
      const hand = frame.hands[slot]; if (!hand) continue;
      const base = slot * 70, wrist = hand[0], start = starts[slot]!;
      hand.forEach((p, j) => axes.forEach((axis, k) => { row[base + j * 3 + k] = (p[axis] - wrist[axis]) / scale * (k === 2 ? 0.5 : 1); }));
      axes.forEach((axis, k) => {
        row[base + 63 + k] = (wrist[axis] - start[axis]) / scale * (k === 2 ? 0.5 : 1);
        const previous = sampled[Math.max(0, i - 1)].hands[slot];
        row[base + 66 + k] = previous ? (wrist[axis] - previous[0][axis]) / scale * (k === 2 ? 0.5 : 1) : 0;
      });
      row[base + 69] = 1;
    }
    if (frame.hands[0] && frame.hands[1]) axes.forEach((axis, k) => { row[140 + k] = (frame.hands[1]![0][axis] - frame.hands[0]![0][axis]) / scale * (k === 2 ? 0.5 : 1); });
    return row.map(Math.fround);
  });
  validateGeometry(result);
  return result;
}
export function validateGeometry(values: number[][]) {
  if (values.length !== 32 || values.some(r => r.length !== FEATURES || r.some(n => !Number.isFinite(n) || Math.fround(n) !== n))) throw new Error("Expected finite float32 [32,143] geometry");
  for (const row of values) for (let slot = 0; slot < 2; slot++) {
    if (![0, 1].includes(row[slot * 70 + 69]) || (!row[slot * 70 + 69] && row.slice(slot * 70, slot * 70 + 69).some(n => n !== 0))) throw new Error("Invalid geometry masks");
  }
  if (values.some(row => (!row[69] || !row[139]) && row.slice(140).some(n => n !== 0))) throw new Error("Invalid between-hand coordinates without both hands");
  if (values.filter(r => r[69] || r[139]).length < 8) throw new Error("Insufficient geometry coverage");
}
export function features(frames: readonly PhraseFrame[], representation: Representation) {
  return representation === GEOMETRY_VERSION ? geometryFeatures(frames) : preprocessPhrase(frames).map(r => Array.from(r));
}
