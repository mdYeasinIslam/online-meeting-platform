import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PhraseSegmenter, frameMotion } from '../../src/@modules/phrase-recognition/experimental/segmenter.ts';
import { features } from '../../src/@modules/phrase-recognition/experimental/features.ts';
import { predictTemplates, validateTemplateModel } from '../../src/@modules/phrase-recognition/experimental/templates.ts';
const root = 'dataset/exports/phrase-v4/experiment-v1/';
const output = 'dataset/exports/phrase-v5/local-integration-v1';
await mkdir(output, { recursive: true, mode: 0o700 });
const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const bytes = await readFile(root + 'application-model.private.json');
const model = validateTemplateModel(JSON.parse(bytes.toString()));
const prepared = await read('dataset/exports/phrase-v3/prepared-v1/prepared.json');
const outcomes = [];
const models = new Map();
for (const recording of Object.values(prepared.groups).flat()) {
    if (!models.has(recording.source.file))
        models.set(recording.source.file, await read('dataset/phrase-training/' + recording.source.file));
    const raw = models.get(recording.source.file).samples[recording.source.index].frames;
    const first = raw[0], last = raw.at(-1);
    const sequence = [...Array.from({ length: 6 }, (_, i) => ({ ...first, timestamp: 1000 + i * 67 })), ...raw.map(f => ({ ...f, timestamp: 1500 + f.timestamp })), ...Array.from({ length: 18 }, (_, i) => ({ ...last, timestamp: 1500 + last.timestamp + 67 * (i + 1) }))];
    const runs = [];
    for (const quiet of [550, 450]) {
        const s = new PhraseSegmenter(quiet), events = [];
        for (const f of sequence) {
            const e = s.push(f);
            if (!e)
                continue;
            try {
                const t = performance.now(), v = features(e.frames, model.representation), p = performance.now(), match = predictTemplates(v, model);
                events.push({ frames: e.frames.length, end: e.endedAt, preprocessMs: p - t, inferenceMs: performance.now() - p, label: match.label, accepted: match.accepted, correct: match.label === recording.label, margin: match.margin, distance: match.distance, reason: match.reason, competing: match.scores.slice(0, 3) });
            }
            catch (error) {
                events.push({ accepted: false, correct: false, error: String(error) });
            }
        }
        runs.push({ quiet, events });
    }
    const loo = predictTemplates(features(raw, model.representation), model, recording.id);
    outcomes.push({ id: recording.id, truth: recording.label, duration: last.timestamp - first.timestamp, meanMotion: raw.reduce((a, f, i) => a + frameMotion(raw[i - 1], f), 0) / raw.length, loo: { label: loo.label, accepted: loo.accepted, margin: loo.margin, distance: loo.distance, reason: loo.reason, competing: loo.scores.slice(0, 3) }, runs });
}
const percentile = (v, p) => v.length ? [...v].sort((a, b) => a - b)[Math.ceil(v.length * p) - 1] : null;
const summaries = [550, 450].map(quiet => { const events = outcomes.flatMap(o => o.runs.find(r => r.quiet === quiet).events); return { quiet, events: events.length, correctAccepted: events.filter(e => e.accepted && e.correct).length, wrongAccepted: events.filter(e => e.accepted && !e.correct).length, preprocessMedian: percentile(events.flatMap(e => 'preprocessMs' in e ? [e.preprocessMs] : []), .5), inferenceMedian: percentile(events.flatMap(e => 'inferenceMs' in e ? [e.inferenceMs] : []), .5), inferenceP95: percentile(events.flatMap(e => 'inferenceMs' in e ? [e.inferenceMs] : []), .95) }; });
const deltas = outcomes.flatMap(o => { const a = o.runs[0].events[0], b = o.runs[1].events[0]; return a && b && 'end' in a && 'end' in b ? [a.end - b.end] : []; });
const afternoon = outcomes.filter(o => o.truth === 5);
const summary = { scope: 'Exploratory training replay with artificial holds; not physical accuracy or remote latency', modelSha256: createHash('sha256').update(bytes).digest('hex'), summaries, boundarySavingMs: { n: deltas.length, median: percentile(deltas, .5), p95: percentile(deltas, .95) }, afternoon: { n: afternoon.length, looCorrect: afternoon.filter(o => o.loo.label === 5).length, looAcceptedCorrect: afternoon.filter(o => o.loo.label === 5 && o.loo.accepted).length, competitors: afternoon.map(o => ({ label: o.loo.label, accepted: o.loo.accepted, margin: o.loo.margin, reason: o.loo.reason, top: o.loo.competing })) } };
await writeFile(output + '/diagnostics.private.json', JSON.stringify({ summary, outcomes }, null, 2), { mode: 0o600 });
console.info(JSON.stringify(summary, null, 2));
