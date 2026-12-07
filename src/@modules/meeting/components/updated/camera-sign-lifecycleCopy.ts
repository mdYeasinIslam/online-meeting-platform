import {
  RoomEvent,
  Track,
  TrackEvent,
  type LocalVideoTrack,
  type Room,
} from "livekit-client";
/** Synchronous invalidation on SDK/media events. Never stops or reacquires media. */
export function bindCameraSignLifecycleCopy(
  room: Room,
  track: LocalVideoTrack | undefined,
  disable: () => void,
) {
  const publicationChanged = (publication: { source: Track.Source }) => {
    if (publication.source === Track.Source.Camera) disable();
  };
  const media = track?.mediaStreamTrack;
  const disconnect = () => disable();
  room.on(RoomEvent.LocalTrackUnpublished, publicationChanged);
  room.on(RoomEvent.LocalTrackPublished, publicationChanged);
  room.on(RoomEvent.Reconnecting, disconnect);
  room.on(RoomEvent.Disconnected, disconnect);
  room.on(RoomEvent.MediaDevicesError, disconnect);
  track?.on(TrackEvent.Muted, disconnect);
  track?.on(TrackEvent.Ended, disconnect);
  track?.on(TrackEvent.Restarted, disconnect);
  media?.addEventListener("ended", disconnect);
  media?.addEventListener("mute", disconnect);
  return () => {
    room.off(RoomEvent.LocalTrackUnpublished, publicationChanged);
    room.off(RoomEvent.LocalTrackPublished, publicationChanged);
    room.off(RoomEvent.Reconnecting, disconnect);
    room.off(RoomEvent.Disconnected, disconnect);
    room.off(RoomEvent.MediaDevicesError, disconnect);
    track?.off(TrackEvent.Muted, disconnect);
    track?.off(TrackEvent.Ended, disconnect);
    track?.off(TrackEvent.Restarted, disconnect);
    media?.removeEventListener("ended", disconnect);
    media?.removeEventListener("mute", disconnect);
  };
}
