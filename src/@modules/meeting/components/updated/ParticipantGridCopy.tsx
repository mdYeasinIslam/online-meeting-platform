"use client";

import { useEffect, useRef, useState } from "react";
import { isTrackReference, useLocalParticipant, useRoomContext, useTracks, VideoTrack, type TrackReferenceOrPlaceholder } from "@livekit/components-react";
import { Maximize2, Minimize2, MonitorUp } from "lucide-react";
import { Track } from "livekit-client";
import type { CSSProperties } from "react";
import ParticipantTileCopy from "./ParticipantTileCopy";

function columnsFor(count: number) {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 8) return Math.min(4, Math.ceil(Math.sqrt(count)));
  return Math.min(5, Math.ceil(Math.sqrt(count)));
}
function participantName(track: TrackReferenceOrPlaceholder) {
  return track.participant.name || track.participant.identity;
}

export default function ParticipantGridCopy({ hostUserId, onModerate, pendingModeration }: { hostUserId: string; onModerate: (identity: string, action: "mute-microphone" | "turn-off-camera" | "unmute-microphone" | "turn-on-camera" | "remove") => void; pendingModeration: { identity: string; action: string }[] }) {
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false });
  const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }], { onlySubscribed: false });
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const canModerate = room.localParticipant.identity === hostUserId;
  const [selectedIdentity, setSelectedIdentity] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onFullscreen = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);
  const selectedScreen = screenTracks.find((track) => track.participant.identity === selectedIdentity) ?? screenTracks[screenTracks.length - 1];
  const columns = columnsFor(cameraTracks.length);
  const rows = Math.max(1, Math.ceil(cameraTracks.length / columns));
  const style = { "--participant-columns": `repeat(${columns}, minmax(0, 1fr))`, "--participant-rows": `repeat(${rows}, minmax(0, 1fr))` } as CSSProperties;
  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current.requestFullscreen();
  };
  const stopPresenting = () => { if (localParticipant.isScreenShareEnabled) void localParticipant.setScreenShareEnabled(false); };
  const filmstrip = <div aria-label="Participant cameras" className="flex min-h-0 gap-2 overflow-x-auto pb-24 lg:w-72 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden">{cameraTracks.map((track) => <div key={track.participant.identity} className="h-32 min-h-32 w-52 min-w-52 lg:h-40 lg:w-full lg:min-w-0"><ParticipantTileCopy trackRef={track} hostUserId={hostUserId} onModerate={onModerate} pendingModeration={pendingModeration} canModerate={canModerate}/></div>)}</div>;
  if (screenTracks.length) return <section className="flex min-h-0 flex-1 flex-col" aria-label="Meeting participants"><div className="hidden absolute top-2 right-2 sm:right-10 md:flex gap-2 items-center px-1 text-xs text-slate-300"><p role="status">{cameraTracks.length} {cameraTracks.length === 1 ? "participant" : "participants"}</p><div className="h-4 w-px bg-gray-300"/><p>Live meeting</p></div><div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden pb-24 lg:flex-row"><div ref={stageRef} className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-black"><div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white"><MonitorUp size={14}/>{selectedScreen ? `${participantName(selectedScreen)} is presenting` : "Screen sharing"}</span>{screenTracks.length > 1 && screenTracks.map((track) => <button type="button" key={track.participant.identity} onClick={() => setSelectedIdentity(track.participant.identity)} className={`cursor-pointer rounded-full px-3 py-1.5 text-xs ${track.participant.identity === selectedScreen?.participant.identity ? "bg-white text-black" : "bg-black/70 text-white"}`}>{participantName(track)}</button>)}<div className="ml-auto flex gap-2"><button type="button" aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} title={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} onClick={toggleFullscreen} className="cursor-pointer rounded-full bg-black/70 p-2 text-white hover:bg-black">{fullscreen ? <Minimize2 size={17}/> : <Maximize2 size={17}/>}</button>{localParticipant.isScreenShareEnabled && <button type="button" onClick={stopPresenting} className="cursor-pointer rounded-full bg-red-700 px-3 py-1.5 text-xs text-white hover:bg-red-600">Stop presenting</button>}</div></div>{selectedScreen && isTrackReference(selectedScreen) && <VideoTrack trackRef={selectedScreen} className="h-full w-full object-contain"/>}</div>{filmstrip}</div></section>;
  return <section className="flex min-h-0 flex-1 flex-col" aria-label="Meeting participants"><div className="hidden absolute top-2 md:top-5 right-2 sm:right-10 md:flex gap-1 sm:gap-2 shrink-0 items-center justify-between px-1 text-xs text-slate-300"><p role="status">{cameraTracks.length} {cameraTracks.length === 1 ? "participant" : "participants"}</p><div className="h-3 md:h-4 w-[0.2px] bg-gray-300"/><span className="hidden md:inline">{cameraTracks.length > 0 && <p>Live <span className="max-sm:hidden">meeting</span></p>}</span></div><div aria-label="Participant video area" className="grid min-h-0 flex-1 grid-cols-1 content-stretch gap-2 overflow-y-auto pb-24 transition-[grid-template-columns,grid-template-rows] duration-300 ease-in-out sm:grid-cols-1 lg:grid-cols-(--participant-columns) lg:grid-rows-(--participant-rows)" style={style}>{cameraTracks.map((track) => <ParticipantTileCopy key={track.participant.identity} trackRef={track} hostUserId={hostUserId} onModerate={onModerate} pendingModeration={pendingModeration} canModerate={canModerate}/>)}{!cameraTracks.length && <p className="m-auto text-slate-300">Waiting for participants…</p>}</div></section>;
}
