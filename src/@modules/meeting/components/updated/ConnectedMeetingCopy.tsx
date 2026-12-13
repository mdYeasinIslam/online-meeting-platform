"use client";

import { useMeetingPhrases } from "@/src/@modules/phrase-recognition/experimental/useMeetingPhrases";
import { localMeetingExperiment } from "@/src/@modules/phrase-recognition/experimental/meeting-runtime";
import SignCaptionComposerCopy from "@/src/@modules/sign-recognition/components/updated/SignCaptionComposerCopy";
import type { RefCallback } from "react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useParticipants,
} from "@livekit/components-react";
import { ConnectionState, LocalVideoTrack, RoomEvent } from "livekit-client";
import { Hand, HandMetal, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { api } from "@/src/@libs/api/client";
import toast from "react-hot-toast";
import { useMeetingConversationCopy } from "@/src/@modules/captions/updated/useMeetingConversationCopy";

import { useSignComposer } from "@/src/@modules/sign-recognition/useSignComposer";
import {
  RecognitionSessionOwner,
  type RecognitionMode,
} from "@/src/@modules/sign-recognition/session-owner";
import { RECOGNITION_MESSAGES } from "@/src/@modules/sign-recognition/config";
import { bindCameraSignLifecycleCopy } from "./camera-sign-lifecycleCopy";
import MeetingControlsCopy from "./MeetingControlsCopy";
import MeetingSidebarCopy from "./MeetingSidebarCopy";
import ParticipantGridCopy from "./ParticipantGridCopy";
import RecordingPanelCopy from "./RecordingPanelCopy";

type SidebarTab = "message" | "sign" | "participants";
type PendingModeration = { identity: string; action: string };

export default function ConnectedMeetingCopy({
  hostUserId,
  roomId,
  starting,
  leaving,
  onLeave,
  endControlRef,
}: {
  hostUserId: string;
  roomId: string;
  starting: boolean;
  leaving: boolean;
  onLeave: () => void;
  endControlRef: RefCallback<HTMLDivElement>;
}) {
  const room = useRoomContext();
  const router = useRouter();
  const participants = useParticipants();
  const state = useConnectionState();
  const { cameraTrack, isCameraEnabled, localParticipant } =
    useLocalParticipant();
  const conversation = useMeetingConversationCopy(room, roomId);
  const {
    captions,
    publish,
    messages,
    send: sendChat,
    pending: chatPending,
    error: chatError,
  } = conversation;
  const track =
    isCameraEnabled && cameraTrack?.track instanceof LocalVideoTrack
      ? cameraTrack.track
      : undefined;
  const connected = state === ConnectionState.Connected;
  const people = [...participants]
    .sort(
      (a, b) =>
        Number(b.identity === hostUserId) - Number(a.identity === hostUserId) ||
        a.identity.localeCompare(b.identity),
    )
    .map((p) => ({
      identity: p.identity,
      name: p.name || p.identity,
      host: p.identity === hostUserId,
      microphone: p.isMicrophoneEnabled,
      camera: p.isCameraEnabled,
    }));
  const experiment = localMeetingExperiment();
  const [mode, setMode] = useState<RecognitionMode>(() =>
    experiment ? "phrase" : "static",
  );
  const [activation, setActivation] = useState<{
    track: LocalVideoTrack;
    media: MediaStreamTrack;
  } | null>(null);
  const [owner] = useState(() => new RecognitionSessionOwner());
  const activeEngine = useSyncExternalStore(
    owner.subscribe,
    owner.getSnapshot,
    owner.getSnapshot,
  );
  useEffect(() => () => owner.cancel(), [owner]);
  const [cameraChanging, setCameraChanging] = useState(false);
  const cameraUsable =
    !cameraChanging &&
    !!track &&
    !track.isMuted &&
    track.mediaStreamTrack.readyState === "live";
  const activationValid =
    connected &&
    cameraUsable &&
    activation?.track === track &&
    activation?.media === track?.mediaStreamTrack;
  // Adjust this render's requested state when the captured camera identity changes.
  // SDK event listeners below invalidate asynchronous work synchronously as well.
  if (activation && !activationValid) setActivation(null);
  const enabled = !!activation && activationValid;
  const disableSign = useCallback(() => {
    owner.cancel();
    setActivation(null);
  }, [owner]);
  useEffect(() => {
    if (!connected || !cameraUsable || !enabled) owner.cancel();
    return bindCameraSignLifecycleCopy(room, track, disableSign);
  }, [
    room,
    track,
    track?.mediaStreamTrack,
    connected,
    cameraUsable,
    disableSign,
    enabled,
    owner,
  ]);
  const automatic = mode === "phrase";
  const composer = useSignComposer(track, connected && !automatic, async caption => { await publish(caption); }, {
    enabled: enabled && !automatic,
    owner,
  });
  const phrases = useMeetingPhrases(
    automatic ? track : undefined,
    connected && automatic && experiment,
    publish,
    {
      enabled: enabled && automatic && experiment,
      owner,
      onUnavailable: disableSign,
    },
  );
  const usable = automatic ? experiment && phrases.usable : composer.usable;
  function changeMode(next: RecognitionMode) {
    disableSign();
    setMode(next);
  }
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SidebarTab>("message");
  const [pendingModeration, setPendingModeration] = useState<
    PendingModeration[]
  >([]);
  const [removeTarget, setRemoveTarget] = useState<{
    identity: string;
    name: string;
  } | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const removeDialog = useRef<HTMLDialogElement>(null);

  const moderate = useCallback(
    async (
      identity: string,
      action:
        | "mute-microphone"
        | "turn-off-camera"
        | "unmute-microphone"
        | "turn-on-camera"
        | "remove",
    ) => {
      if (
        identity === localParticipant.identity ||
        localParticipant.identity !== hostUserId
      )
        return;
      const target = people.find((person) => person.identity === identity);
      if (!target) return;
      if (action === "remove") {
        setRemoveTarget({ identity, name: target.name });
        removeDialog.current?.showModal();
        return;
      }
      const sameMedia = action.includes("microphone")
        ? "microphone"
        : action.includes("camera")
          ? "camera"
          : "remove";
      if (
        pendingModeration.some(
          (item) =>
            item.identity === identity && item.action.includes(sameMedia),
        )
      )
        return;
      setPendingModeration((current) => [...current, { identity, action }]);
      try {
        await api(`/meetings/${encodeURIComponent(roomId)}/moderation`, {
          method: "POST",
          body: { identity, action },
        });
        toast.success(
          action === "mute-microphone"
            ? `${target.name}'s microphone was muted.`
            : action === "unmute-microphone"
              ? `${target.name}'s microphone was allowed.`
              : action === "turn-off-camera"
                ? `${target.name}'s camera was turned off.`
                : `${target.name}'s camera was allowed.`,
        );
      } catch (failure) {
        toast.error(
          failure instanceof Error
            ? failure.message
            : "Moderation action failed.",
        );
      } finally {
        setPendingModeration((current) =>
          current.filter(
            (item) => !(item.identity === identity && item.action === action),
          ),
        );
      }
    },
    [hostUserId, localParticipant.identity, pendingModeration, people, roomId],
  );

  async function confirmRemove() {
    if (!removeTarget || removePending) return;
    setRemovePending(true);
    try {
      await api(`/meetings/${encodeURIComponent(roomId)}/moderation`, {
        method: "POST",
        body: { identity: removeTarget.identity, action: "remove" },
      });
      toast.success(`${removeTarget.name} was removed.`);
      removeDialog.current?.close();
      setRemoveTarget(null);
    } catch (failure) {
      toast.error(
        failure instanceof Error
          ? failure.message
          : "Could not remove participant.",
      );
    } finally {
      setRemovePending(false);
    }
  }

  useEffect(() => {
    const onData = (
      payload: Uint8Array,
      participant?: { identity: string },
    ) => {
      if (participant?.identity !== hostUserId) return;
      try {
        const message = JSON.parse(new TextDecoder().decode(payload)) as {
          type?: string;
          action?: string;
        };
        if (message.type !== "host-moderation") return;
        if (message.action === "mute-microphone") {
          toast("The host muted your microphone.");
        }
        if (message.action === "turn-off-camera") {
          toast("The host turned off your camera.");
        }
        if (message.action === "unmute-microphone")
          toast("The host unmuted your microphone.");
        if (
          message.action === "turn-on-camera" ||
          message.action === "allow-camera"
        )
          toast("The host turned on your camera.");
        if (message.action === "remove") {
          toast.error("The host removed you from the meeting.");
          disableSign();
          void room.disconnect();
          router.replace("/dashboard/overview");
        }
      } catch {
        /* Ignore unrelated room data. */
      }
    };
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [disableSign, hostUserId, localParticipant, room, router]);

  function toggleSignRecognition() {
    if (!enabled) {
      setSidebarOpen(true);
      setActiveTab("sign");
    }
    if (enabled) {
      disableSign();
      return;
    }
    if (!track || !connected || !cameraUsable || !usable) return;
    owner.cancel();
    setActivation({ track, media: track.mediaStreamTrack });
  }

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-hidden mt-">
      <main className=" flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
        {state !== ConnectionState.Connected && (
          <p
            role="status"
            className="absolute left-2 top-2 z-10 rounded-full bg-black/60 px-3 py-1.5 text-xs text-slate-200"
          >
            {state === ConnectionState.Reconnecting
              ? "Reconnecting… your media may pause."
              : "Connecting to meeting…"}
          </p>
        )}
        <RecordingPanelCopy roomId={roomId} hostUserId={hostUserId} />
        <ParticipantGridCopy
          hostUserId={hostUserId}
          pendingModeration={pendingModeration}
          onModerate={(identity, action) => void moderate(identity, action)}
        />
        <MeetingControlsCopy
          endControlRef={endControlRef}
          starting={starting}
          leaving={leaving}
          onLeave={() => {
            disableSign();
            onLeave();
          }}
          onCameraOff={disableSign}
          onCameraChanging={setCameraChanging}
          signControl={
            <button
              type="button"
              aria-label={
                enabled ? "Stop sign recognition" : "Start sign recognition"
              }
              aria-pressed={enabled}
              disabled={
                leaving ||
                starting ||
                state !== ConnectionState.Connected ||
                !cameraUsable ||
                (!enabled && !usable)
              }
              title={
                usable || enabled
                  ? automatic
                    ? phrases.status
                    : RECOGNITION_MESSAGES[composer.status.phase]
                  : "Connect and turn on your camera to recognize signs"
              }
              onClick={toggleSignRecognition}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:opacity-40 cursor-pointer ${enabled ? "bg-emerald-700 hover:bg-emerald-600" : "bg-[#3c4048] hover:bg-[#4a4e57]"} `}
            >
              {enabled ? <HandMetal size={21} /> : <Hand size={21} />}
            </button>
          }
        />
      </main>
      <MeetingSidebarCopy
        phraseControls={
          process.env.NODE_ENV === "development" ? (
            <div>
              {!experiment && (
                <p role="status" className="p-3 text-sm">
                  Static Alphabet selected. Automatic phrases are unavailable on
                  this server; static alphabet composition remains available.
                </p>
              )}
              <details
                className="hidden p-3 text-sm"
                data-testid="meeting-research-controls"
              >
                <summary>Research controls</summary>
                {experiment && (
                  <>
                    <label className="p-3 text-sm">
                      Recognition mode{" "}
                      <select
                        aria-label="Recognition mode"
                        value={mode}
                        onChange={(event) =>
                          changeMode(event.target.value as RecognitionMode)
                        }
                        className="bg-slate-800"
                      >
                        <option value="static">
                          Static alphabet (manual composition)
                        </option>
                        <option value="phrase">
                          Experimental automatic phrases
                        </option>
                      </select>
                    </label>
                  </>
                )}
                <details
                  className="p-3 text-xs"
                  data-testid="meeting-recognition-diagnostics"
                >
                  <summary>Active recognition diagnostics</summary>
                  <p>
                    Selected mode: {mode} · Active engine: {activeEngine} ·
                    Static recognizer:{" "}
                    {activeEngine === "static" &&
                    ["ready", "no-hand", "unknown", "recognizing"].includes(
                      composer.status.phase,
                    )
                      ? "running"
                      : "stopped"}{" "}
                    · Experimental recognizer:{" "}
                    {activeEngine === "phrase" ? phrases.phase : "stopped"} ·
                    Static status: {composer.status.phase}
                  </p>
                  <p>
                    Loaded model: {phrases.modelVersion} · Initialization:{" "}
                    {phrases.modelLoading
                      ? "loading"
                      : phrases.ready
                        ? "ready"
                        : "missing or invalid"}{" "}
                    · Camera track:{" "}
                    {track
                      ? `${track.mediaStreamTrack.readyState}, ${track.mediaStreamTrack.getSettings().width ?? "?"}×${track.mediaStreamTrack.getSettings().height ?? "?"}`
                      : "unavailable"}
                  </p>
                  {phrases.recognition && (
                    <p>
                      Segmentation: {phrases.recognition.segmentation} · Frames:{" "}
                      {phrases.recognition.frames} · Sequence:{" "}
                      {phrases.recognition.durationMs.toFixed(0)} ms · Last
                      sequence: {phrases.recognition.lastFrames} frames /{" "}
                      {phrases.recognition.lastDurationMs.toFixed(0)} ms · Top
                      phrase: {phrases.recognition.topPhrase} · Evidence:{" "}
                      {phrases.recognition.evidence?.toFixed(3)} · Reason:{" "}
                      {phrases.recognition.reason} · Last accepted:{" "}
                      {phrases.recognition.lastAccepted} · Publication:{" "}
                      {phrases.recognition.publication}
                    </p>
                  )}
                  <p>Caption persistence: {conversation.persistenceMs === null ? "pending" : `${conversation.persistenceMs.toFixed(1)} ms`}</p>
                </details>
                {automatic && (
                  <>
                    <input
                      aria-label="Optional phrase model override"
                      type="file"
                      accept=".json"
                      disabled={enabled || phrases.modelLoading}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void phrases.load(file);
                      }}
                    />
                    <p className="text-xs">The local meeting loads colab-v2-lstm automatically; this input is an optional private-template override.</p>
                    <label>
                      End evidence{" "}
                      <select
                        aria-label="End evidence"
                        className="bg-slate-800"
                        disabled={enabled}
                        value={phrases.quietMs}
                        onChange={(event) =>
                          phrases.setQuietMs(Number(event.target.value))
                        }
                      >
                        <option value={300}>300 ms fast live (default)</option>
                        <option value={450}>450 ms experimental</option>
                        <option value={550}>550 ms demo default</option>
                      </select>
                    </label>
                    <p className="text-xs">
                      Raw / accepted hands: {phrases.diagnostics?.rawHands ?? 0}{" "}
                      / {phrases.diagnostics?.acceptedHands ?? 0} ·{" "}
                      {phrases.diagnostics?.fps.toFixed(1) ?? "0"} FPS · First
                      accepted hands:{" "}
                      {phrases.firstHandsMs?.toFixed(0) ?? "not observed"} ms
                    </p>
                    <pre
                      data-testid="recognition-startup-timings"
                      className="whitespace-pre-wrap text-xs"
                    >
                      {JSON.stringify(
                        {
                          model: phrases.modelLoad.timings,
                          trackerStartedAt: phrases.trackerStartedAt,
                          tracker: phrases.timings,
                          firstHandsMs: phrases.firstHandsMs,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </>
                )}
              </details>
              {automatic ? (
                <section
                  className="space-y-3 p-4"
                  aria-label="Sign Language Mode"
                >
                  <p className="hidden">
                    Sign Language Mode supports six predefined Bangla phrases.
                  </p>
                  <p role="status">{phrases.status}</p>
                  {["error", "unavailable"].includes(
                    phrases.modelLoad.phase,
                  ) && (
                    <button
                      className="rounded bg-emerald-700 px-3 py-2"
                      onClick={() => void phrases.retry()}
                    >
                      Retry Sign Language Mode
                    </button>
                  )}
                </section>
              ) : (
                <SignCaptionComposerCopy
                  composer={composer}
                  connected={connected}
                />
              )}
            </div>
          ) : undefined
        }
        historyError={conversation.historyError}
        onRetryHistory={() => void conversation.retryHistory()}
        hasEarlier={conversation.hasEarlier}
        onLoadEarlier={() => void conversation.loadEarlier()}
        messages={messages}
        captions={captions}
        composer={composer}
        localParticipantId={localParticipant.identity}
        chatError={chatError}
        chatPending={chatPending}
        onSendChat={sendChat}
        onRetryChat={(id) => conversation.retryChat(id)}
        open={sidebarOpen}
        onOpen={() => setSidebarOpen(true)}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        connected={connected}
        participants={people}
        onModerate={(identity, action) => void moderate(identity, action)}
        pendingModeration={pendingModeration}
      />
      <dialog
        ref={removeDialog}
        aria-labelledby="remove-participant-title"
        aria-describedby="remove-participant-description"
        onCancel={(event) => {
          event.preventDefault();
          if (!removePending) {
            removeDialog.current?.close();
            setRemoveTarget(null);
          }
        }}
        className="m-auto w-[min(90vw,30rem)] rounded-xl border border-slate-600 bg-slate-900 p-6 text-white backdrop:bg-black/70"
      >
        <h2 id="remove-participant-title" className="text-xl font-bold">
          Remove participant?
        </h2>
        <p id="remove-participant-description" className="my-4">
          Are you sure you want to remove{" "}
          {removeTarget?.name || "this participant"} from the meeting? They will
          be disconnected from the current meeting.
        </p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={removePending}
            onClick={() => {
              removeDialog.current?.close();
              setRemoveTarget(null);
            }}
            className="rounded border px-4 py-2 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed hover:bg-gray-400!"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={removePending}
            onClick={() => void confirmRemove()}
            className="flex items-center gap-2 rounded bg-red-700 hover:bg-red-800 px-4 py-2 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            {removePending && (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            )}
            {removePending ? "Removing…" : "Remove participant"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
