import { readFile } from "node:fs/promises";
import { validatePrepared, writeJSON, type Prepared } from "../phrase/data.ts";
import { PhraseSegmenter } from "../../src/@modules/phrase-recognition/experimental/segmenter.ts";
import { features } from "../../src/@modules/phrase-recognition/experimental/features.ts";
import { predictTemplates, validateTemplateModel } from "../../src/@modules/phrase-recognition/experimental/templates.ts";
const root = "dataset/exports/phrase-v4/experiment-v1/";
const model = validateTemplateModel(JSON.parse(await readFile(root + "application-model.private.json", "utf8")));
const prepared = validatePrepared(JSON.parse(await readFile("dataset/exports/phrase-v3/prepared-v1/prepared.json", "utf8")) as Prepared);
const sources = new Map(), outcomes = [];
for (const recording of Object.values(prepared.groups).flat()) {
  if (!sources.has(recording.source.file)) sources.set(recording.source.file, JSON.parse(await readFile("dataset/phrase-training/" + recording.source.file, "utf8")));
  const raw = sources.get(recording.source.file).samples[recording.source.index].frames;
  const first = raw[0], last = raw.at(-1);
  const sequence = [...Array.from({ length: 6 }, (_, i) => ({ ...first, timestamp: 1000 + i * 67 })), ...raw.map((f: { timestamp: number }) => ({ ...f, timestamp: 1500 + f.timestamp })), ...Array.from({ length: 18 }, (_, i) => ({ ...last, timestamp: 1500 + last.timestamp + 67 * (i + 1) }))];
  const segmenter = new PhraseSegmenter(), events = [];
  for (const frame of sequence) {
    const event = segmenter.push(frame);
    if (!event) continue;
    try {
      const match = predictTemplates(features(event.frames, model.representation), model);
      events.push({ id: event.id, frames: event.frames.length, label: match.label, accepted: match.accepted, reason: match.reason, correct: match.label === recording.label });
    } catch (error) { events.push({ id: event.id, accepted: false, correct: false, reason: error instanceof Error ? error.message : String(error) }); }
  }
  outcomes.push({ id: recording.id, truth: recording.label, events });
}
const events = outcomes.flatMap(o => o.events);
const report = { scope: "FULL-DATA TRAINING recordings with artificial prefix/suffix holds; not independent or physical-camera accuracy", recordings: outcomes.length, eventCount: events.length, recordingsWithEvents: outcomes.filter(o => o.events.length).length, recordingsWithOneCorrectAccepted: outcomes.filter(o => o.events.some(e => e.accepted && e.correct)).length, acceptedEvents: events.filter(e => e.accepted).length, wrongAcceptedEvents: events.filter(e => e.accepted && !e.correct).length, outcomes };
await writeJSON(root + "continuous-training-replay.private.json", report);
console.info({ ...report, outcomes: "private report only" });
