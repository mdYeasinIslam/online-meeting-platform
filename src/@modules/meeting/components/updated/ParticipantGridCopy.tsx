"use client";

import { useRoomContext, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import type { CSSProperties } from "react";
import ParticipantTileCopy from "./ParticipantTileCopy";

function columnsFor(count: number) {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 8) return Math.min(4, Math.ceil(Math.sqrt(count)));
  return Math.min(5, Math.ceil(Math.sqrt(count)));
}

export default function ParticipantGridCopy({
  hostUserId,
  onModerate,
  pendingModeration,
}: {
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
  pendingModeration: { identity: string; action: string }[];
}) {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false },
  );
  const room = useRoomContext();
  const canModerate = room.localParticipant.identity === hostUserId;
  const columns = columnsFor(tracks.length);
  const rows = Math.max(1, Math.ceil(tracks.length / columns));
  const style = {
    "--participant-columns": `repeat(${columns}, minmax(0, 1fr))`,
    "--participant-rows": `repeat(${rows}, minmax(0, 1fr))`,
  } as CSSProperties;

  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label="Meeting participants"
    >
      <div className="hidden absolute top-2 md:top-5  right-2 sm:right-10 md:flex gap-1 sm:gap-2 shrink-0 items-center justify-between px-1 text-xs text-slate-300">
        <p role="status">
          {tracks.length} {tracks.length === 1 ? "participant" : "participants"}
        </p>
        <div className="h-3 md:h-4 w-[0.2px] bg-gray-300" />
        <span className="hidden md:inline">
          {tracks.length > 0 && (
            <p>
              Live <span className="max-sm:hidden">meeting</span>
            </p>
          )}
        </span>
      </div>
      <div
        aria-label="Participant video area"
        className="grid min-h-0 flex-1 grid-cols-1 content-stretch gap-2 overflow-y-auto pb-24 transition-[grid-template-columns,grid-template-rows] duration-300 ease-in-out sm:grid-cols-1 lg:grid-cols-(--participant-columns) lg:grid-rows-(--participant-rows)"
        style={style}
      >
        {tracks.map((track) => (
          <ParticipantTileCopy
            key={track.participant.identity}
            trackRef={track}
            hostUserId={hostUserId}
            onModerate={onModerate}
            pendingModeration={pendingModeration}
            canModerate={canModerate}
          />
        ))}
        {!tracks.length && (
          <p className="m-auto text-slate-300">Waiting for participants…</p>
        )}
      </div>
    </section>
  );
}
