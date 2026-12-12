"use client";
import { useEffect, useRef, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import toast from "react-hot-toast";
import {
  recordingRequestCopy,
  type RecordingStateCopy,
} from "./recording-clientCopy";

export default function RecordingPanelCopy({
  roomId,
  hostUserId,
}: {
  roomId: string;
  hostUserId: string;
}) {
  const room = useRoomContext();
  const isHost = room.localParticipant.identity === hostUserId;
  const [state, setState] = useState<RecordingStateCopy | null>(null);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(Date.now());
  const previousStatus = useRef<string | null>(null);
  const providerActive = useRef(room.isRecording);

  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    const refresh = async () => {
      if (
        busy ||
        controller.signal.aborted ||
        room.state !== ConnectionState.Connected
      )
        return;
      busy = true;
      try {
        const next = await recordingRequestCopy<RecordingStateCopy>(
          roomId,
          "",
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const status = next.recording?.status ?? null;
        if (
          status === "completed" &&
          previousStatus.current &&
          previousStatus.current !== "completed"
        )
          toast.success("Recording saved privately.");
        if (
          status === "failed" &&
          previousStatus.current &&
          previousStatus.current !== "failed"
        )
          toast.error("Recording could not be saved.");
        previousStatus.current = status;
        setState(next);
      } catch {
        /* Meeting remains usable if recording status is temporarily unavailable. */
      } finally {
        busy = false;
      }
    };
    const changed = (active: boolean) => {
      providerActive.current = active;
      void refresh();
    };
    room.on(RoomEvent.RecordingStatusChanged, changed);
    const timer = window.setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, 3000);
    void refresh();
    return () => {
      controller.abort();
      window.clearInterval(timer);
      room.off(RoomEvent.RecordingStatusChanged, changed);
    };
  }, [room, roomId]);

  const recording = state?.recording;
  const active =
    providerActive.current ||
    recording?.status === "recording" ||
    recording?.status === "starting";
  const finalizing = recording?.status === "processing";
  const started = recording?.startedAt ? Date.parse(recording.startedAt) : now;
  const elapsed = Math.max(0, Math.floor((now - started) / 1000));
  if ((!isHost && !active && !finalizing) || (!state && !active)) return null;

  async function act(action: "start" | "stop") {
    if (pending) return;
    setPending(true);
    try {
      await recordingRequestCopy(roomId, `/${action}`, {});
      const next = await recordingRequestCopy<RecordingStateCopy>(roomId);
      setState(next);
      if (action === "start") toast.success("Recording started.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Recording action failed.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      aria-label="Meeting recording"
      // className="absolute top-1.5 right-50 mb-2 max-xl:w-fit flex min-h-10 items-center gap-2 rounded-full xl:border border-white/10 xl:bg-[#24262d] px-3 md:py-2 text-sm text-slate-100 z-10"
      className="absolute top-0 md:top-1.5 right-0 md:right-50 lg:right-50 mb-2 max-xl:w-fit flex min-h-10 items-center gap-2 rounded-full  px-3 md:py-2 text-sm text-slate-100 z-10"
      role="status"
      aria-live="polite"
    >
      {active && (
        <span
          aria-label="Recording active"
          className="h-2.5 w-2.5 rounded-full bg-red-500"
        />
      )}
      <span className="hidden ">
        {finalizing
          ? "Finalizing recording…"
          : active
            ? `Recording ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`
            : `Recording: ${state?.enabled ? "Ready" : "Unavailable"}`}
      </span>
      {isHost && state?.enabled && !finalizing && (
        <button
          type="button"
          disabled={pending || recording?.status === "starting"}
          onClick={() => void act(active ? "stop" : "start")}
          className="rounded-lg border border-white/20 px-2 md:px-3 py-0.5 md:py-1.5 text-xs hover:bg-white/10 disabled:opacity-40 cursor-pointer"
        >
          {pending
            ? "Please wait…"
            : active
              ? "Stop Recording"
              : "Start Recording"}
        </button>
      )}
    </section>
  );
}
