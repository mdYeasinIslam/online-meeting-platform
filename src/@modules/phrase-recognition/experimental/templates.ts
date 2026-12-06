import { GEOMETRY_VERSION, validateGeometry, type Representation } from "./features.ts";
import { validatePhraseFeatures } from "../preprocess.ts";
export type Method = "dtw" | "aligned";
export interface Template { id: string; label: number; values: number[][]; }
export interface TemplateModel { kind: "bdsl-private-template-v1"; version: string; representation: Representation; method: Method; vocabularyVersion: "bdsl-phrase-v3-pilot-v1"; labels: string[]; templates: Template[]; radii: number[]; margin: number; deployable: false; evaluation: string; }
export interface Match { label: number; bangla: string; accepted: boolean; reason: string; confidence: number; margin: number; distance: number; scores: { label: number; bangla: string; score: number; distance: number }[]; latencyMs: number; }
function meanSquared(a: number[], b: number[], start: number, count: number) {
  let sum = 0; for (let i = start; i < start + count; i++) { const d = a[i] - b[i]; sum += Math.min(4, d * d); }
  return sum / count;
}
export function frameDistance(a: number[], b: number[], representation: Representation) {
  if (representation !== GEOMETRY_VERSION) return meanSquared(a, b, 0, 126) + 0.5 * (Math.abs(a[126] - b[126]) + Math.abs(a[127] - b[127]));
  let total = 0;
  for (let hand = 0; hand < 2; hand++) {
    const base = hand * 70;
    if (a[base + 69] !== b[base + 69]) total += 0.7;
    else if (a[base + 69]) total += 0.65 * meanSquared(a, b, base, 63) + 0.2 * meanSquared(a, b, base + 63, 3) + 0.05 * meanSquared(a, b, base + 66, 3);
  }
  if (a[69] && a[139] && b[69] && b[139]) total += 0.1 * meanSquared(a, b, 140, 3);
  return total;
}
/** Bounded Sakoe-Chiba DTW; no reversal or hand swapping. */
export function sequenceDistance(a: number[][], b: number[][], representation: Representation, method: Method) {
  if (method === "aligned") return a.reduce((sum, r, i) => sum + frameDistance(r, b[i], representation), 0) / 32;
  let previous = new Float64Array(33).fill(Infinity); previous[0] = 0;
  for (let i = 1; i <= 32; i++) {
    const row = new Float64Array(33).fill(Infinity);
    for (let j = Math.max(1, i - 8); j <= Math.min(32, i + 8); j++) row[j] = frameDistance(a[i - 1], b[j - 1], representation) + Math.min(previous[j], row[j - 1], previous[j - 1]);
    previous = row;
  }
  return previous[32] / 64;
}
export function decide(distances: number[], model: Pick<TemplateModel, "radii" | "margin" | "labels">): Match {
  const ranked = distances.map((distance, label) => ({ label, distance })).sort((a, b) => a.distance - b.distance || a.label - b.label);
  const best = ranked[0], second = ranked[1], radius = model.radii[best.label];
  const margin = Number.isFinite(second.distance) ? (second.distance - best.distance) / Math.max(second.distance, 1e-8) : 0;
  const reason = best.label === 6 ? "Nearest known negative gesture" : best.distance > radius ? "Outside training-derived match radius" : margin < model.margin ? "Ambiguous between phrases" : "Accepted template match";
  return { label: best.label, bangla: model.labels[best.label], accepted: best.label !== 6 && best.distance <= radius && margin >= model.margin, reason, confidence: Math.max(0, Math.min(1, 1 - best.distance / Math.max(radius, 1e-8))), margin, distance: best.distance, scores: ranked.map(r => ({ ...r, bangla: model.labels[r.label], score: Number.isFinite(r.distance) ? Math.exp(-r.distance / Math.max(model.radii[r.label], 1e-8)) : 0 })), latencyMs: 0 };
}
export function predictTemplates(values: number[][], model: TemplateModel, excludeId?: string) {
  const start = performance.now();
  const distances = Array<number>(7).fill(Infinity);
  for (const t of model.templates) if (t.id !== excludeId) distances[t.label] = Math.min(distances[t.label], sequenceDistance(values, t.values, model.representation, model.method));
  return { ...decide(distances, model), latencyMs: performance.now() - start };
}
export function validateTemplateModel(input: unknown): TemplateModel {
  const m = input as TemplateModel;
  const expected = ["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?", "আমি ভালো আছি", "শুভ অপরাহ্ণ", "অচেনা বা অসমর্থিত ইশারা"];
  if (!m || m.kind !== "bdsl-private-template-v1" || !m.version || m.deployable !== false || m.vocabularyVersion !== "bdsl-phrase-v3-pilot-v1" || ![GEOMETRY_VERSION, "phrase-frame-index-v1"].includes(m.representation) || !["dtw", "aligned"].includes(m.method) || JSON.stringify(m.labels) !== JSON.stringify(expected) || !Array.isArray(m.templates) || m.templates.length < 6 || m.templates.length > 500 || !Array.isArray(m.radii) || m.radii.length !== 7 || m.radii.some(r => !Number.isFinite(r) || r <= 0) || !Number.isFinite(m.margin) || m.margin < 0 || m.margin > 1) throw new Error("Incompatible private template model contract");
  const ids = new Set();
  for (const t of m.templates) {
    if (!t.id || ids.has(t.id) || !Number.isInteger(t.label) || t.label < 0 || t.label > 6) throw new Error("Invalid template identity/class");
    ids.add(t.id);
    if (m.representation === GEOMETRY_VERSION) validateGeometry(t.values); else validatePhraseFeatures(t.values);
  }
  if (Array.from({ length: 6 }, (_, i) => i).some(label => !m.templates.some(t => t.label === label))) throw new Error("Missing supported phrase templates");
  return m;
}
