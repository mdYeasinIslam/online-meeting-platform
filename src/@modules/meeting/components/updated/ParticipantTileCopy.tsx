"use client";

import {
  isTrackReference,
  useIsMuted,
  useParticipantInfo,
  VideoTrack,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Loader2, Mic, MicOff, Video, VideoOff, UserRoundX } from "lucide-react";
import { Track } from "livekit-client";

export default function ParticipantTileCopy({
  trackRef,
  hostUserId,
  onModerate,
  canModerate,
  pendingModeration,
}: {
  trackRef: TrackReferenceOrPlaceholder;
  hostUserId: string;
  onModerate: (
    identity: string,
    action:
      | "mute-microphone"
      | "turn-off-camera"
      | "unmute-microphone"
      | "turn-on-camera"
      | "remove",
  ) => void;
  canModerate: boolean;
  pendingModeration: { identity: string; action: string }[];
}) {
  const { participant } = trackRef;
  const participantIdentity = participant.identity;
  const { name, identity } = useParticipantInfo({ participant });
  const cameraMuted = useIsMuted(trackRef);
  const microphoneMuted = useIsMuted({
    participant,
    source: Track.Source.Microphone,
  });
  const videoAvailable =
    !cameraMuted && isTrackReference(trackRef) && !!trackRef.publication.track;
  const displayName = name || participant.name || "Participant";
  const targetIsHost = identity === hostUserId;
  const micAction = microphoneMuted ? "unmute-microphone" : "mute-microphone";
  const cameraAction = cameraMuted ? "turn-on-camera" : "turn-off-camera";
  const micPending = pendingModeration.some((item) => item.identity === participantIdentity && item.action === micAction);
  const cameraPending = pendingModeration.some((item) => item.identity === participantIdentity && item.action === cameraAction);

  return (
    <article
      data-participant={identity}
      data-local={participant.isLocal}
      aria-label={`${displayName}${participant.isLocal ? " (you)" : ""}`}
      className="group relative h-full aspect-auto min-h-36 overflow-hidden rounded-2xl border border-white/10 bg-[#20232b] shadow-lg transition-[border-color,transform] duration-200 hover:border-white/25"
    >
      {canModerate && !targetIsHost && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-3 bg-black/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
          <button
            type="button"
            title={microphoneMuted ? "Allow microphone" : "Mute microphone"}
            aria-label={`${microphoneMuted ? "Allow" : "Mute"} ${displayName}'s microphone`}
            onClick={() =>
              onModerate(
                participantIdentity,
                microphoneMuted ? "unmute-microphone" : "mute-microphone",
              )
            }
            disabled={pendingModeration.some((item) => item.identity === participantIdentity && item.action.includes("microphone"))}
            className="rounded-full bg-slate-900/90 hover:bg-slate-600 p-3 text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {micPending ? <Loader2 size={20} className="animate-spin" /> : microphoneMuted ? <Mic size={20} /> : <MicOff size={20} />}
          </button>
          <button
            type="button"
            title={cameraMuted ? "Allow camera" : "Turn off camera"}
            aria-label={`${cameraMuted ? "Allow" : "Turn off"} ${displayName}'s camera`}
            onClick={() =>
              onModerate(
                participantIdentity,
                cameraMuted ? "turn-on-camera" : "turn-off-camera",
              )
            }
            disabled={pendingModeration.some((item) => item.identity === participantIdentity && item.action.includes("camera"))}
            className="rounded-full bg-slate-900/90 hover:bg-slate-600 p-3 text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cameraPending ? <Loader2 size={20} className="animate-spin" /> : cameraMuted ? <Video size={20} /> : <VideoOff size={20} />}
          </button>
          <button
            type="button"
            title="Remove participant"
            aria-label={`Remove ${displayName} from meeting`}
            onClick={() => onModerate(participantIdentity, "remove")}
            disabled={pendingModeration.some((item) => item.identity === participantIdentity)}
            className="rounded-full bg-red-700 p-3 text-white hover:bg-red-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            <UserRoundX size={20} />
          </button>
        </div>
      )}
      {videoAvailable && isTrackReference(trackRef) ? (
        // Mirror camera presentation for everyone; keep source pixels and screen shares unchanged.
        <VideoTrack
          trackRef={trackRef}
          style={
            trackRef.source === Track.Source.Camera
              ? { transform: "scaleX(-1)", scale: "1" }
              : undefined
          }
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#20232b]">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-600 text-2xl font-semibold text-white">
            {displayName.trim().slice(0, 1).toUpperCase()}
          </span>
          <span className="flex items-center gap-2 text-sm text-slate-300">
            <VideoOff size={16} aria-hidden="true" />
            {cameraMuted ? "Camera off" : "Waiting for video…"}
          </span>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pb-3 pt-8 text-sm">
        <span className="min-w-0 truncate font-medium">
          {displayName}
          {participant.isLocal && " (you)"}
        </span>
        {identity === hostUserId && (
          <span className="shrink-0 rounded bg-blue-600/90 px-2 py-0.5 text-xs">
            Host
          </span>
        )}
        {microphoneMuted && (
          <span
            className="ml-auto flex shrink-0 items-center gap-1 rounded bg-red-700/90 px-2 py-1 text-xs"
            aria-label="Microphone muted"
          >
            <MicOff size={14} aria-hidden="true" /> Muted
          </span>
        )}
      </div>
    </article>
  );
}
