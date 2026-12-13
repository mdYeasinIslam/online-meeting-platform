"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalVideoTrack } from "livekit-client";
import { PhraseCamera, type TrackingDiagnostics } from "../camera";
import type { CaptionSubmission } from "../../captions/types";
import type { RecognitionControl } from "../../sign-recognition/session-owner";
import { automaticPhraseModel } from "./automatic-model";
import type { ModelLoadState } from "./automatic-model";
import { createHandDetector, type TrackingTiming } from "../../research/hand-tracker";
import { cachedMeetingModel, localMeetingExperiment, MeetingPhraseRuntime, type CaptionDeliveryTiming } from "./meeting-runtime";
import { importLocalEngine, loadTfjsPhraseEngine, templateEngine, type LocalEngine } from "./local-engine";

const initialLoad: ModelLoadState = { phase: "idle", message: "Waiting for a local meeting", version: "None", timings: null };

export function useMeetingPhrases(track: LocalVideoTrack | undefined, connected: boolean, publish: (caption: CaptionSubmission, current?: () => boolean) => Promise<void | CaptionDeliveryTiming>, control: RecognitionControl) {
  const { enabled, owner, onUnavailable } = control;
  const localExperiment = localMeetingExperiment();
  const [detectorPhase, setDetectorPhase] = useState("stopped");
  const [modelLoad, setModelLoad] = useState<ModelLoadState>(initialLoad);
  const [engine, setEngine] = useState<LocalEngine | null>(null);
  const engineRef = useRef<LocalEngine | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState("");
  const [diagnostics, setDiagnostics] = useState<TrackingDiagnostics | null>(null);
  const [recognition, setRecognition] = useState<ReturnType<MeetingPhraseRuntime["snapshot"]> | null>(null);
  const [initializationMs, setInitializationMs] = useState<number | null>(null);
  const [quietMs, setQuietMs] = useState(300);
  const [trackerStartedAtValue, setTrackerStartedAt] = useState(0);
  const [timings, setTimings] = useState<TrackingTiming[]>([]);
  const [firstHandsMs, setFirstHandsMs] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const modelLoading = modelLoad.phase === "loading";
  const publishRef = useRef(publish);
  useEffect(() => { publishRef.current = publish; }, [publish]);
  const usable = connected && !!track && !track.isMuted && track.mediaStreamTrack.readyState === "live";
  const ready = !!engine && modelLoad.phase === "ready";

  const installEngine = useCallback((next: LocalEngine) => {
    if (engineRef.current !== next) engineRef.current?.dispose();
    engineRef.current = next;
    setEngine(next);
  }, []);

  // The exported Colab LSTM is public and is loaded for every connected meeting.
  // The private DTW model remains a localhost-only development fallback.
  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    const startedAt = performance.now();
    setModelLoad({ ...initialLoad, phase: "loading", message: "Loading colab-v2-lstm…" });
    void (async () => {
      try {
        const next = await loadTfjsPhraseEngine("/phrase-v2-lstm");
        if (cancelled) { next.dispose(); return; }
        installEngine(next);
        setModelLoad({ phase: "ready", message: "colab-v2-lstm ready", version: next.name, timings: { fetchMs: performance.now() - startedAt, integrityMs: 0, validationMs: 0, totalMs: performance.now() - startedAt } });
      } catch (primaryError) {
        if (cancelled) return;
        if (!localExperiment) {
          setModelLoad({ ...initialLoad, phase: "error", message: `colab-v2-lstm unavailable: ${primaryError instanceof Error ? primaryError.message : "load failed"}` });
          return;
        }
        try {
          await automaticPhraseModel.prepare();
          const template = cachedMeetingModel();
          if (!template) throw new Error("No approved local fallback model is available");
          if (cancelled) return;
          const fallback = templateEngine(template);
          installEngine(fallback);
          setModelLoad({ phase: "ready", message: `colab-v2-lstm unavailable; using approved DTW fallback (${primaryError instanceof Error ? primaryError.message : "load failed"})`, version: fallback.name, timings: null });
        } catch (fallbackError) {
          if (cancelled) return;
          setModelLoad({ ...initialLoad, phase: "error", message: `LSTM and local fallback unavailable: ${fallbackError instanceof Error ? fallbackError.message : "load failed"}` });
        }
      }
    })();
    return () => {
      cancelled = true;
      const current = engineRef.current;
      engineRef.current = null;
      current?.dispose();
      setEngine(value => value === current ? null : value);
    };
  }, [connected, installEngine, localExperiment, retryCount]);

  useEffect(() => {
    if (!enabled || !usable || !track || !ready || !engine) return;
    let cancelled = false;
    let camera: PhraseCamera | undefined;
    let runtime: MeetingPhraseRuntime | undefined;
    const active = () => !cancelled && owner.owns("phrase");
    return owner.activate("phrase", {
      async start() {
        if (engineRef.current !== engine) { setStatusUnavailable(); return; }
        const video = document.createElement("video"); video.muted = true; video.playsInline = true;
        runtime = new MeetingPhraseRuntime(engine, caption => {
          if (!active() || !connected || track.isMuted || track.mediaStreamTrack.readyState !== "live") return Promise.reject(new Error("Recognition paused"));
          return publishRef.current(caption, active);
        }, text => { if (active()) { setRecognition(runtime!.snapshot()); setRuntimeStatus(text); } }, quietMs);
        let diagnosticAt = 0, handsSeen = false;
        const trackerStartedAt = performance.now(); setTrackerStartedAt(trackerStartedAt); setTimings([]); setFirstHandsMs(null);
        camera = new PhraseCamera(video, (frame, time, stats) => {
          if (!active()) return;
          if (!handsSeen && stats.acceptedHands) { handsSeen = true; setFirstHandsMs(performance.now() - trackerStartedAt); }
          void runtime!.frame(frame);
          if (time - diagnosticAt > 300) { diagnosticAt = time; setDiagnostics(stats); setRecognition(runtime!.snapshot()); }
        }, message => { runtime?.stop(); if (active()) { setDetectorPhase("error"); setRuntimeStatus(message); onUnavailable?.(); } }, { camera: async () => { throw new Error("Meeting recognition must borrow the existing camera"); }, detector: () => createHandDetector(process.env.NEXT_PUBLIC_LOCAL_RECOGNITION_ASSETS === "1" ? "/api/local-recognition-assets/0.4.1675469240/" : undefined), now: () => performance.now() }, undefined, {
          attach: element => { track.attach(element); }, detach: element => { track.detach(element); },
          usable: () => active() && !track.isMuted && track.mediaStreamTrack.readyState === "live",
        }, timing => { if (active()) { setTimings(values => [...values, timing]); if (timing.phase === "first-frame") { setDetectorPhase("running"); setRuntimeStatus(`Listening · ${engine.name}`); } } });
        setDetectorPhase("starting"); setRuntimeStatus(`Loading hand tracker · ${engine.name}…`);
        try {
          const initializedAt = performance.now(); await camera.start();
          if (active()) setInitializationMs(performance.now() - initializedAt);
        } catch (error) {
          runtime.stop(); await camera.dispose();
          if (active()) { setDetectorPhase("error"); setRuntimeStatus(`Camera initialization failed: ${String(error)}`); onUnavailable?.(); }
        }
      },
      stop() { cancelled = true; runtime?.stop(); void camera?.dispose().catch(() => undefined); },
      async release() { await camera?.dispose(); },
    });
  }, [enabled, usable, track, connected, quietMs, owner, ready, engine, onUnavailable]);

  useEffect(() => () => {
    engineRef.current?.dispose();
    engineRef.current = null;
  }, []);

  // Runtime-only messages stay separate from the model loader's readiness status.
  function setStatusUnavailable() { setDetectorPhase("error"); setRuntimeStatus("Loaded phrase engine is no longer available"); }

  const load = async (file: File) => {
    setModelLoad({ ...initialLoad, phase: "loading", message: "Validating imported local model…" });
    try {
      const next = await importLocalEngine([file]);
      installEngine(next);
      setModelLoad({ ...initialLoad, phase: "ready", message: `${next.name} ready`, version: next.name });
    } catch (error) {
      setModelLoad({ ...initialLoad, phase: "error", message: `Model import failed: ${error instanceof Error ? error.message : "unknown error"}` });
    }
  };
  const retry = () => { setEngine(null); setModelLoad(initialLoad); setRetryCount(value => value + 1); };
  const status = !ready ? modelLoad.message : !enabled && detectorPhase === "error" ? runtimeStatus : enabled && !usable ? "Paused: reconnect or turn on your camera" : !enabled ? `${modelLoad.version} ready` : runtimeStatus || modelLoad.message;

  return { enabled, usable, ready, phase: enabled && usable ? detectorPhase : "stopped", modelVersion: modelLoad.version, modelLoading, diagnostics, recognition, initializationMs, modelLoad, timings, trackerStartedAt: trackerStartedAtValue, firstHandsMs, retry, status, load, quietMs, setQuietMs };
}
