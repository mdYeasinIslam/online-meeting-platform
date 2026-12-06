"use client";
import { useEffect, useRef, useState } from "react";
import { PhraseCamera, type TrackingDiagnostics } from "../camera";
import { drawHandLandmarks } from "../../research/hand-overlay";
import type { PhraseFrame } from "../preprocess";
import { PhraseSegmenter } from "../experimental/segmenter";
import { importLocalEngine, type LocalEngine } from "../experimental/local-engine";
import { ContinuousPhrasePipeline, recognizePhraseSequence, sequenceQuality } from "../experimental/continuous";
import type { Match } from "../experimental/templates";
const labels = ["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?", "আমি ভালো আছি", "শুভ অপরাহ্ণ"];
const empty: TrackingDiagnostics = { rawHands: 0, acceptedHands: 0, fps: 0, handedness: [] };
const button = "rounded-lg bg-emerald-700 px-4 py-2 disabled:opacity-40";
const errorText = (e: unknown) => e instanceof Error ? e.message : "Recognition failed";
type TestResult = { expected: number | null; predicted: number; accepted: boolean; correct: boolean | null; reason: string };
export default function ExperimentalPhraseDemo() {
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<LocalEngine | null>(null), camera = useRef<PhraseCamera | null>(null);
  const continuous = useRef<ContinuousPhrasePipeline | null>(null);
  const segmenter = useRef(new PhraseSegmenter()), capture = useRef<PhraseFrame[] | null>(null);
  const alive = useRef(true), generation = useRef(0), url = useRef<string | null>(null), automatic = useRef(false);
  const seen = useRef(new Set<number>()), serial = useRef(0), expected = useRef<number | null>(null);
  const [modelName, setModelName] = useState("No private model imported"), [loading, setLoading] = useState(false);
  const [source, setSource] = useState("camera"), [mode, setMode] = useState("controlled"), [speed, setSpeed] = useState(0.25);
  const [sourceState, setSourceState] = useState("Stopped"), [recording, setRecording] = useState(false), [frames, setFrames] = useState(0);
  const [stats, setStats] = useState(empty), [aspect, setAspect] = useState(4 / 3);
  const [state, setState] = useState("waiting"), [status, setStatus] = useState("Import the private model, then start controlled recording first.");
  const [error, setError] = useState(""), [result, setResult] = useState<Match | null>(null);
  const [outputs, setOutputs] = useState<{ id: number; text: string }[]>([]), [tests, setTests] = useState<TestResult[]>([]);
  const [quality, setQuality] = useState("No sequence"), [motion, setMotion] = useState(0);
  const [quietMs, setQuietMs] = useState(550);
  const [expectedValue, setExpectedValue] = useState("");
  useEffect(() => {
    alive.current = true;
    const jobs = generation;
    return () => {
      alive.current = false; jobs.current++; automatic.current = false; capture.current = null;
      engine.current?.dispose(); engine.current = null;
      const session = camera.current; camera.current = null;
      const currentUrl = url.current; url.current = null;
      void Promise.resolve(session?.dispose()).catch(() => undefined).finally(() => { if (currentUrl) URL.revokeObjectURL(currentUrl); });
    };
  }, []);
  async function importModel(files: File[]) {
    const job = ++generation.current; setLoading(true); setError("");
    try {
      const next = await importLocalEngine(files);
      if (!alive.current || job !== generation.current) { next.dispose(); return; }
      engine.current?.dispose(); engine.current = next; setModelName(next.name); setResult(null); setOutputs([]); setTests([]);
      setStatus("Model imported locally. Start controlled recording; no data is uploaded.");
    } catch (e) { if (alive.current && job === generation.current) setError(errorText(e)); }
    finally { if (alive.current && job === generation.current) setLoading(false); }
  }
  function infer(sequence: readonly PhraseFrame[], eventId?: number, automaticPrediction?: Match) {
    if (!engine.current) return;
    if (eventId !== undefined) { if (seen.current.has(eventId)) return; seen.current.add(eventId); if (seen.current.size > 200) seen.current.delete(seen.current.values().next().value!); }
    try {
      setError("");
      const quality = sequenceQuality(sequence);
      setQuality(`${quality.frames} frames; ${(quality.coverage * 100).toFixed(0)}% hand coverage; ${quality.fps.toFixed(1)} source FPS; ${(quality.spanMs / 1000).toFixed(2)} s`);
      // Expected labels remain scoring-only and never enter either inference path.
      const prediction = automaticPrediction ?? recognizePhraseSequence(engine.current, sequence).match;
      setResult(prediction); setStatus(prediction.reason);
      if (prediction.accepted) setOutputs(old => [...old.slice(-29), { id: ++serial.current, text: prediction.bangla }]);
      setTests(old => [...old.slice(-99), { expected: expected.current, predicted: prediction.label, accepted: prediction.accepted, correct: expected.current === null ? null : expected.current === prediction.label, reason: prediction.reason }]);
    } catch (e) { setResult(null); setStatus("Sequence rejected; no caption"); setError(errorText(e)); }
  }
  function finish() { const sequence = capture.current; capture.current = null; setRecording(false); if (sequence) infer(sequence); }
  const inferRef = useRef(infer), finishRef = useRef(finish);
  useEffect(() => { inferRef.current = infer; finishRef.current = finish; });
  async function stop() {
    automatic.current = false; capture.current = null; setRecording(false); segmenter.current.reset();
    const session = camera.current; camera.current = null;
    if (alive.current) setSourceState("Stopping");
    try { await session?.dispose(); } catch (e) { if (alive.current) setError(errorText(e)); }
    if (alive.current) { setSourceState("Stopped"); setStats(empty); setState("waiting"); drawHandLandmarks(canvas.current, []); }
  }
  async function start() {
    if (!video.current || camera.current || !engine.current) return;
    if (source === "video" && !url.current) { setError("Choose a local video first"); return; }
    setError(""); setSourceState("Starting"); continuous.current = new ContinuousPhrasePipeline(engine.current, quietMs); segmenter.current = continuous.current.segmenter; seen.current.clear(); automatic.current = mode === "continuous";
    let updated = 0;
    const session = new PhraseCamera(video.current, (raw, time, diagnostics, detector, mediaTime) => {
      if (!alive.current || camera.current !== session) return;
      const frame = { ...raw, timestamp: mediaTime ?? time };
      const element = video.current, overlay = canvas.current;
      if (overlay && element?.videoWidth) { overlay.width = element.videoWidth; overlay.height = element.videoHeight; }
      drawHandLandmarks(overlay, detector.multiHandLandmarks);
      if (capture.current) {
        const list = capture.current;
        if (!list.length || frame.timestamp > list.at(-1)!.timestamp) list.push(frame);
        if (list.length >= 160 || (list.length > 1 && frame.timestamp - list[0].timestamp >= 8000)) finishRef.current();
      }
      if (automatic.current) {
        const completed = continuous.current?.push(frame);
        if (completed?.prediction) inferRef.current(completed.segment.frames, completed.segment.id, completed.prediction.match);
        else if (completed?.error) { setResult(null); setStatus("Sequence rejected; no caption"); setError(completed.error); }
      }
      if (time - updated >= 200) {
        setStats(diagnostics); setFrames(capture.current?.length ?? segmenter.current.frameCount);
        setState(automatic.current ? segmenter.current.state : capture.current ? "controlled recording" : "waiting");
        setMotion(segmenter.current.motion); if (automatic.current) setStatus(segmenter.current.reason);
        updated = time;
      }
    }, reason => { if (alive.current && camera.current === session) { setError(reason); void stop(); } }, undefined, source === "video" ? { url: url.current!, playbackRate: speed, ended: () => {
      if (!alive.current || camera.current !== session) return;
      if (capture.current) finishRef.current();
      else if (automatic.current) setStatus("Video ended. A final unfinished movement is discarded; include a pause or use controlled mode.");
      void stop();
    } } : undefined);
    camera.current = session;
    try { await session.start(); if (alive.current && camera.current === session) { setSourceState("Running"); setStatus(mode === "continuous" ? "Move to sign; pause briefly between complete phrases." : "Click Start Recording just before signing, then Finish Recording."); } }
    catch (e) { if (alive.current && camera.current === session) { setError(errorText(e)); await stop(); } }
  }
  function record() {
    if (sourceState !== "Running" || mode !== "controlled" || capture.current) return;
    if (source === "video" && video.current) { video.current.currentTime = 0; void video.current.play().catch(e => { setError(errorText(e)); capture.current = null; setRecording(false); }); }
    capture.current = []; setRecording(true); setFrames(0); setResult(null); setError(""); setStatus("Sign one complete phrase, then finish.");
  }
  const stopped = sourceState === "Stopped";
  const scored = tests.filter(t => t.correct !== null);
  return <section className="container mx-auto max-w-6xl space-y-5 px-4 py-8">
    <h1 className="text-3xl font-semibold">Bangla Sign Language — Live Phrase Recognition</h1>
    <p className="text-amber-200">Private experimental mode. Scores are match evidence, not calibrated accuracy. Full-data templates include all 109 training recordings; new live-camera accuracy is unmeasured. Nothing is sent to meetings.</p>
    <div className="rounded-xl border border-slate-600 bg-slate-900 p-5 space-y-3">
      <label className="block">Private application model or evaluated TFJS files
        <input aria-label="Private model files" type="file" multiple accept=".json,.bin" disabled={!stopped || loading} className="block mt-2" onChange={e => void importModel(Array.from(e.target.files ?? []))} />
      </label>
      <p>Choose <code>application-model.private.json</code>; for original run-v1 comparison choose model.json, weights.bin, labels.json and inference-contract.json together.</p>
      <p data-testid="experimental-model-status">{loading ? "Loading local files" : modelName}</p>
    </div>
    <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-4 rounded-xl border border-slate-600 bg-slate-900 p-5">
      <label className="block">Recognition mode <select aria-label="Experimental recognition mode" value={mode} disabled={!stopped} className="rounded bg-slate-800 p-2" onChange={e => setMode(e.target.value)}><option value="controlled">Controlled recording first</option><option value="continuous">Automatic continuous recognition</option></select></label>
      <label className="block">End evidence <select aria-label="Experimental end evidence" disabled={!stopped} value={quietMs} onChange={e => setQuietMs(Number(e.target.value))}><option value={550}>550 ms original</option><option value={450}>450 ms experimental</option></select></label>
      <label className="block">Input source <select aria-label="Experimental input source" value={source} disabled={!stopped} className="rounded bg-slate-800 p-2" onChange={e => setSource(e.target.value)}><option value="camera">Webcam</option><option value="video">Local video</option></select></label>
      {source === "video" && <><label className="block">Local video file <input aria-label="Experimental local video" type="file" accept="video/*" disabled={!stopped} onChange={e => { const f = e.target.files?.[0]; if (!f) return; if (url.current) URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(f); }} /></label><label className="block">Playback speed <select aria-label="Experimental playback speed" value={speed} disabled={!stopped} onChange={e => setSpeed(Number(e.target.value))}><option value={0.25}>0.25×</option><option value={0.5}>0.5×</option><option value={1}>1×</option></select></label><p className="text-sm">Source timestamps preserve signing speed at slower playback. Use unmirrored video; slower playback is not a live-speed benchmark.</p></>}
      <div className="relative overflow-hidden rounded-lg bg-black" style={{ aspectRatio: aspect }}>
        <video ref={video} muted playsInline aria-label="Experimental mirrored camera" className="h-full w-full -scale-x-100 object-contain" onLoadedMetadata={() => { if (video.current?.videoWidth) setAspect(video.current.videoWidth / video.current.videoHeight); }} />
        <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100" aria-hidden="true" />
      </div><p className="text-sm">Green points and preview are mirrored together. Detector input and left/right training slots are unmirrored.</p>
      <div className="flex flex-wrap gap-2"><button className={button} disabled={!stopped || !engine.current || loading} onClick={() => void start()}>Start Experimental Camera / Video</button><button className={button} disabled={stopped} onClick={() => void stop()}>Stop Experimental Source</button><button className={button} disabled={sourceState !== "Running" || recording || mode !== "controlled"} onClick={record}>Start Controlled Recording</button><button className={button} disabled={!recording} onClick={finish}>Finish Controlled Recording</button></div>
      <dl className="grid grid-cols-2 gap-2 text-sm"><div><dt>Source</dt><dd data-testid="experimental-source-state">{sourceState}</dd></div><div><dt>Raw / accepted hands</dt><dd data-testid="experimental-hands">{stats.rawHands} / {stats.acceptedHands}</dd></div><div><dt>Detector FPS</dt><dd>{stats.fps.toFixed(1)}</dd></div><div><dt>Segmentation state</dt><dd data-testid="experimental-segmentation">{state}</dd></div><div><dt>Frames</dt><dd>{frames}</dd></div><div><dt>Motion / threshold</dt><dd>{motion.toFixed(2)} / 0.65</dd></div></dl>
      <p className="text-sm">Handedness: {stats.handedness.map(h => `${h.label} ${(h.confidence * 100).toFixed(1)}% ${h.accepted ? "accepted" : "filtered"}`).join("; ") || "No hands"}</p>
    </div><div className="space-y-4 rounded-xl border border-slate-600 bg-slate-900 p-5">
      <p role="status" data-testid="experimental-status">{status}</p>{error && <p role="alert" className="text-red-300">{error}</p>}
      <p data-testid="experimental-quality">{quality}</p>
      {result && <div><p data-testid="experimental-prediction">{result.accepted ? result.bangla : "Rejected — no caption"}</p><p data-testid="experimental-rejection">{result.reason}</p><p>Inference: {result.latencyMs.toFixed(1)} ms · evidence {result.confidence.toFixed(3)} · margin {result.margin.toFixed(3)}</p><ol>{result.scores.slice(0, 3).map(s => <li key={s.label}>{s.bangla}: score {s.score.toFixed(3)} · distance {Number.isFinite(s.distance) ? s.distance.toFixed(4) : "unavailable"}</li>)}</ol></div>}
      <h2 className="text-xl">Automatic Bangla text</h2><div data-testid="experimental-captions" lang="bn" className="min-h-24 rounded bg-slate-800 p-4 text-2xl">{outputs.map(o => <p key={o.id}>{o.text}</p>)}</div>
      <button className={button} onClick={() => setOutputs([])}>Clear local captions</button>
      <details><summary>Optional local scoring and recording diagnostics</summary><label className="block">Expected phrase (scoring only)<select aria-label="Expected phrase scoring only" value={expectedValue} onChange={e => { setExpectedValue(e.target.value); expected.current = e.target.value === "" ? null : Number(e.target.value); }}><option value="">Not scored</option>{labels.map((label, i) => <option key={i} value={i}>{label}</option>)}<option value={6}>Unknown / unsupported</option></select></label>
        <p data-testid="experimental-test-summary">Scored {scored.length}; correct argmax {scored.filter(t => t.correct).length}; accepted {scored.filter(t => t.accepted).length}; wrong accepted {scored.filter(t => t.accepted && !t.correct).length}. Expected labels never enter recognition.</p>
        <label className="block">Local landmark take JSON (diagnostic replay; may be training data)<input aria-label="Local landmark take" type="file" accept=".json" disabled={!stopped || !engine.current} onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return;
          try { if (f.size > 20 * 1024 * 1024) throw new Error("Landmark file too large"); const value = JSON.parse(await f.text()); const sequence = value.frames ?? value.samples?.[0]?.frames; if (!Array.isArray(sequence)) throw new Error("No raw frames found"); if (alive.current) inferRef.current(sequence); }
          catch (cause) { if (alive.current) setError(errorText(cause)); }
        }} /></label>
        <button className={button} onClick={() => { const blob = new Blob([JSON.stringify({ model: modelName, scope: "local diagnostic, not independent accuracy", trials: tests }, null, 2)], { type: "application/json" }); const href = URL.createObjectURL(blob), a = document.createElement("a"); a.href = href; a.download = "local-sign-testing.json"; a.click(); setTimeout(() => URL.revokeObjectURL(href), 1000); }}>Download local testing summary</button>
      </details><ul>{labels.map(label => <li key={label} lang="bn">{label}</li>)}</ul>
      <p className="text-sm text-amber-200">Pause about half a second between phrases. Very long, idle, partial, unfamiliar and ambiguous gestures may be rejected. Static hand poses may require controlled recording. Segmentation thresholds need physical-camera verification.</p>
    </div></div>
  </section>;
}
