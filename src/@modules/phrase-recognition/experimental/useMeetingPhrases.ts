"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LocalVideoTrack } from "livekit-client";
import { PhraseCamera, type TrackingDiagnostics } from "../camera";
import type { CaptionSubmission } from "../../captions/types";
import type { RecognitionControl } from "../../sign-recognition/session-owner";
import { automaticPhraseModel } from "./automatic-model";
import { createHandDetector, type TrackingTiming } from "../../research/hand-tracker";
import { cachedMeetingModel, MeetingPhraseRuntime } from "./meeting-runtime";

export function useMeetingPhrases(track: LocalVideoTrack | undefined, connected: boolean, publish: (caption: CaptionSubmission, current?: () => boolean) => Promise<void>, control: RecognitionControl) {
  const { enabled, owner, onUnavailable } = control;
  const [detectorPhase, setDetectorPhase] = useState("stopped");
  const modelLoad = useSyncExternalStore(automaticPhraseModel.subscribe, automaticPhraseModel.getSnapshot, automaticPhraseModel.getSnapshot);
  const modelVersion = modelLoad.version;
  const [status, setStatus] = useState("Import the private application model in this tab");
  const [diagnostics, setDiagnostics] = useState<TrackingDiagnostics | null>(null);
  const [recognition, setRecognition] = useState<ReturnType<MeetingPhraseRuntime["snapshot"]> | null>(null);
  const [initializationMs, setInitializationMs] = useState<number | null>(null);
  const [quietMs, setQuietMs] = useState(550);
  const [trackerStartedAtValue, setTrackerStartedAt] = useState(0);
  const [timings, setTimings] = useState<TrackingTiming[]>([]);
  const [firstHandsMs, setFirstHandsMs] = useState<number | null>(null);
  const modelLoading = modelLoad.phase === "loading";
  const publishRef = useRef(publish);
  useEffect(() => { publishRef.current = publish; }, [publish]);
  const usable = connected && !!track && !track.isMuted && track.mediaStreamTrack.readyState === "live";
  const ready = modelLoad.phase === "ready";
  useEffect(() => { if (enabled && connected && !ready) void automaticPhraseModel.prepare(); }, [enabled, connected, ready]);
  useEffect(() => {
    if (!enabled || !usable || !track || !ready) return;
    let cancelled = false;
    let camera: PhraseCamera | undefined;
    let runtime: MeetingPhraseRuntime | undefined;
    const active = () => !cancelled && owner.owns("phrase");
    return owner.activate("phrase", {
      async start() {
        const model = cachedMeetingModel();
        if (!model) { setStatus("Experimental model unavailable; recognition stopped"); return; }
        const video = document.createElement("video"); video.muted = true; video.playsInline = true;
        runtime = new MeetingPhraseRuntime(model, caption => {
          if (!active() || !connected || track.isMuted || track.mediaStreamTrack.readyState !== "live") return Promise.reject(new Error("Recognition paused"));
          return publishRef.current(caption, active);
        }, text => { if (active()) { setStatus(text); setRecognition(runtime!.snapshot()); } }, quietMs);
        let diagnosticAt = 0, handsSeen = false;
        const trackerStartedAt = performance.now(); setTrackerStartedAt(trackerStartedAt); setTimings([]); setFirstHandsMs(null);
        camera = new PhraseCamera(video, (frame, time, stats) => {
          if (!active()) return;
          if (!handsSeen && stats.acceptedHands) { handsSeen = true; setFirstHandsMs(performance.now() - trackerStartedAt); }
          void runtime!.frame(frame);
          if (time - diagnosticAt > 300) { diagnosticAt = time; setDiagnostics(stats); setRecognition(runtime!.snapshot()); }
        }, message => { runtime?.stop(); if (active()) { setDetectorPhase("error"); setStatus(message); onUnavailable?.(); } }, { camera: async () => { throw new Error("Meeting recognition must borrow the existing camera"); }, detector: () => createHandDetector(process.env.NEXT_PUBLIC_LOCAL_RECOGNITION_ASSETS === "1" ? "/api/local-recognition-assets/0.4.1675469240/" : undefined), now: () => performance.now() }, undefined, {
          attach: element => { track.attach(element); }, detach: element => { track.detach(element); },
          usable: () => active() && !track.isMuted && track.mediaStreamTrack.readyState === "live",
        }, timing => { if (active()) { setTimings(values => [...values, timing]); if (timing.phase === "first-frame") { setDetectorPhase("running"); setStatus("Listening for complete phrases; captions send automatically"); } } });
        setDetectorPhase("starting"); setStatus("Loading hand tracker…");
        try {
          const initializedAt = performance.now(); await camera.start();
          if (active()) setInitializationMs(performance.now() - initializedAt);
        } catch (error) {
          runtime.stop(); await camera.dispose();
          if (active()) { setDetectorPhase("error"); setStatus(`Camera initialization failed: ${String(error)}`); onUnavailable?.(); }
        }
      },
      stop() { cancelled = true; runtime?.stop(); void camera?.dispose().catch(() => undefined); },
      async release() { await camera?.dispose(); },
    });
  }, [enabled, usable, track, connected, quietMs, owner, ready, onUnavailable]);
  const load = (file: File) => automaticPhraseModel.importFile(file);

  return { enabled, usable, ready, phase: enabled && usable ? detectorPhase : "stopped", modelVersion, modelLoading, diagnostics, recognition, initializationMs, modelLoad, timings, trackerStartedAt: trackerStartedAtValue, firstHandsMs, retry: () => automaticPhraseModel.prepare(), status: !ready ? modelLoad.message : !enabled && detectorPhase === "error" ? status : enabled && !usable ? "Paused: reconnect or turn on your camera" : !enabled && ready ? "Sign Language Mode ready" : status, load, quietMs, setQuietMs };
}
