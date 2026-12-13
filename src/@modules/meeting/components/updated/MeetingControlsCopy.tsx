// "use client";
// import {
//   useEffect,
//   useRef,
//   useState,
//   type ReactNode,
//   type RefCallback,
// } from "react";
// import {
//   useConnectionState,
//   useLocalParticipant,
// } from "@livekit/components-react";
// import { ConnectionState } from "livekit-client";
// import { deviceMessage } from "@/src/@modules/livekit/errors";
// import {
//   LoaderCircle,
//   Mic,
//   MicOff,
//   PhoneOff,
//   Video,
//   VideoOff,
// } from "lucide-react";

// export default function MeetingControlsCopy({
//   starting,
//   leaving,
//   onLeave,
//   signControl,
//   endControlRef,
//   onCameraOff,
//   onCameraChanging,
// }: {
//   starting: boolean;
//   leaving: boolean;
//   onLeave: () => void;
//   signControl: ReactNode;
//   endControlRef: RefCallback<HTMLDivElement>;
//   onCameraOff?: () => void;
//   onCameraChanging?: (changing: boolean) => void;
// }) {
//   const { localParticipant, isMicrophoneEnabled, isCameraEnabled } =
//     useLocalParticipant();
//   const state = useConnectionState();
//   const lock = useRef(false);
//   const mounted = useRef(true);
//   useEffect(() => {
//     mounted.current = true;
//     return () => {
//       mounted.current = false;
//     };
//   }, []);
//   const [pending, setPending] = useState(false);
//   const [error, setError] = useState("");
//   async function toggle(device: "Camera" | "Microphone") {
//     if (lock.current) return;
//     lock.current = true;
//     setPending(true);
//     setError("");
//     try {
//       if (device === "Camera") {
//         if (localParticipant.isCameraEnabled) onCameraOff?.();
//         onCameraChanging?.(true);
//         await localParticipant.setCameraEnabled(
//           !localParticipant.isCameraEnabled,
//         );
//       } else
//         await localParticipant.setMicrophoneEnabled(
//           !localParticipant.isMicrophoneEnabled,
//         );
//     } catch (failure) {
//       if (mounted.current) setError(deviceMessage(device, failure));
//     } finally {
//       lock.current = false;
//       if (mounted.current && device === "Camera") onCameraChanging?.(false);
//       if (mounted.current) setPending(false);
//       else
//         for (const publication of localParticipant.trackPublications.values())
//           publication.track?.stop();
//     }
//   }
//   const disabled =
//     starting || pending || leaving || state !== ConnectionState.Connected;
//   return (
//     <footer className="fixed bottom-4 left-1/2 z-40 max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-3xl border border-white/10 bg-[#24262d]/95 p-2 shadow-2xl backdrop-blur">
//       <div className="flex items-center justify-start gap-2  sm:gap-3">
//         <button
//           title={isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"}
//           aria-label={
//             isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"
//           }
//           disabled={disabled}
//           aria-pressed={isMicrophoneEnabled}
//           onClick={() => void toggle("Microphone")}
//           className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${isMicrophoneEnabled ? "bg-[#3c4048] hover:bg-[#4a4e57]" : "bg-red-700 hover:bg-red-600"}`}
//         >
//           {/* {pending && (
//             <LoaderCircle size={21} className="animate-spin" />
//           )} */}
//           {isMicrophoneEnabled ? <Mic size={21} /> : <MicOff size={21} />}
//         </button>
//         <button
//           title={isCameraEnabled ? "Turn camera off" : "Turn camera on"}
//           aria-label={isCameraEnabled ? "Turn camera off" : "Turn camera on"}
//           disabled={disabled}
//           aria-pressed={isCameraEnabled}
//           onClick={() => void toggle("Camera")}
//           className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${isCameraEnabled ? "bg-[#3c4048] hover:bg-[#4a4e57]" : "bg-red-700 hover:bg-red-600"}`}
//         >
//           {isCameraEnabled ? <Video size={21} /> : <VideoOff size={21} />}
//         </button>
//         {signControl}
//         <div className="flex flex-wrap items-center justify-center gap-2 sm:flex-nowrap sm:gap-3">
//           <button
//             title="Leave meeting"
//             aria-label={leaving ? "Leaving meeting" : "Leave meeting"}
//             disabled={leaving}
//             onClick={onLeave}
//             className="flex h-12 w-12 items-center justify-center rounded-full bg-red-700 transition-colors hover:bg-red-600 disabled:opacity-50 cursor-pointer"
//           >
//             {leaving ? (
//               <LoaderCircle size={21} className="animate-spin" />
//             ) : (
//               <PhoneOff size={21} />
//             )}
//           </button>
//           <div ref={endControlRef} className="contents" />
//         </div>
//       </div>
//       {error && (
//         <p role="alert" className="mt-3 text-amber-200">
//           {error}
//         </p>
//       )}
//     </footer>
//   );
// }

"use client";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefCallback,
} from "react";
import {
  useConnectionState,
  useLocalParticipant,
} from "@livekit/components-react";
import { ConnectionState } from "livekit-client";
import { deviceMessage } from "@/src/@modules/livekit/errors";
import {
  LoaderCircle,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  MoreVertical,
  PhoneOff,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { cn } from "@/src/@libs/utils/cn";

export default function MeetingControlsCopy({
  starting,
  leaving,
  onLeave,
  signControl,
  endControlRef,
  onCameraOff,
  onCameraChanging,
}: {
  starting: boolean;
  leaving: boolean;
  onLeave: () => void;
  signControl: ReactNode;
  endControlRef: RefCallback<HTMLDivElement>;
  onCameraOff?: () => void;
  onCameraChanging?: (changing: boolean) => void;
}) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const state = useConnectionState();
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const screenLock = useRef(false);
  const [screenPending, setScreenPending] = useState(false);
  // small device-e controls panel open/close
  const [open, setOpen] = useState(false);

  async function toggle(device: "Camera" | "Microphone") {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      if (device === "Camera") {
        if (localParticipant.isCameraEnabled) onCameraOff?.();
        onCameraChanging?.(true);
        await localParticipant.setCameraEnabled(
          !localParticipant.isCameraEnabled,
        );
      } else
        await localParticipant.setMicrophoneEnabled(
          !localParticipant.isMicrophoneEnabled,
        );
    } catch (failure) {
      if (mounted.current) setError(deviceMessage(device, failure));
    } finally {
      lock.current = false;
      if (mounted.current && device === "Camera") onCameraChanging?.(false);
      if (mounted.current) setPending(false);
      else
        for (const publication of localParticipant.trackPublications.values())
          publication.track?.stop();
    }
  }
  const screenShareSupported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  async function toggleScreenShare() {
    if (screenLock.current || !screenShareSupported || disabled) return;
    screenLock.current = true;
    setScreenPending(true);
    setError("");
    try {
      if (isScreenShareEnabled) {
        await localParticipant.setScreenShareEnabled(false);
      } else {
        try {
          await localParticipant.setScreenShareEnabled(true, { audio: true });
        } catch (failure) {
          const name = failure instanceof DOMException ? failure.name : (failure as { name?: string })?.name;
          if (name === "NotAllowedError" || name === "AbortError") return;
          await localParticipant.setScreenShareEnabled(true, { audio: false });
        }
      }
    } catch (failure) {
      if (mounted.current) setError(`Screen sharing failed: ${failure instanceof Error ? failure.message : "Please try again."}`);
    } finally {
      screenLock.current = false;
      if (mounted.current) setScreenPending(false);
    }
  }
  const disabled =
    starting || pending || leaving || state !== ConnectionState.Connected;

  return (
    <footer
      className={cn(
        "fixed bottom-4 left-4 z-40",
        // sm+: ager moto center pill design
        "sm:left-1/2 sm:max-w-[calc(100vw-1rem)] sm:-translate-x-1/2 sm:rounded-3xl sm:border sm:border-white/10 sm:bg-[#24262d]/95 sm:p-2 sm:shadow-2xl sm:backdrop-blur",
      )}
    >
      <div className="flex flex-col items-start gap-2 sm:block">
        {/* Controls panel: small device-e vertical popup, sm+ e ager moto horizontal */}
        <div
          id="meeting-controls-panel"
          className={cn(
            "flex origin-bottom-left flex-col items-center gap-2 rounded-3xl border border-white/10 bg-[#24262d]/95 p-2 shadow-2xl backdrop-blur transition-all duration-300 ease-in-out",
            open
              ? "visible translate-y-0 scale-100 opacity-100"
              : "pointer-events-none invisible translate-y-2 scale-95 opacity-0",
            // sm+: shobshomoy visible, pill style parent-er upor
            "sm:pointer-events-auto sm:visible sm:translate-y-0 sm:scale-100 sm:flex-row sm:justify-start sm:gap-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:opacity-100 sm:shadow-none sm:backdrop-blur-none",
          )}
        >
          <button
            title={
              isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"
            }
            aria-label={
              isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"
            }
            disabled={disabled}
            aria-pressed={isMicrophoneEnabled}
            onClick={() => void toggle("Microphone")}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${isMicrophoneEnabled ? "bg-[#3c4048] hover:bg-[#4a4e57]" : "bg-red-700 hover:bg-red-600"}`}
          >
            {isMicrophoneEnabled ? <Mic size={21} /> : <MicOff size={21} />}
          </button>
          <button
            title={isCameraEnabled ? "Turn camera off" : "Turn camera on"}
            aria-label={isCameraEnabled ? "Turn camera off" : "Turn camera on"}
            disabled={disabled}
            aria-pressed={isCameraEnabled}
            onClick={() => void toggle("Camera")}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${isCameraEnabled ? "bg-[#3c4048] hover:bg-[#4a4e57]" : "bg-red-700 hover:bg-red-600"}`}
          >
            {isCameraEnabled ? <Video size={21} /> : <VideoOff size={21} />}
          </button>
          <button
            type="button"
            title={!screenShareSupported ? "Screen sharing is not supported in this browser" : isScreenShareEnabled ? "Stop presenting" : "Present your screen"}
            aria-label={!screenShareSupported ? "Screen sharing is not supported in this browser" : isScreenShareEnabled ? "Stop presenting" : "Present your screen"}
            disabled={disabled || screenPending || !screenShareSupported}
            aria-pressed={isScreenShareEnabled}
            onClick={() => void toggleScreenShare()}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${isScreenShareEnabled ? "bg-emerald-700 hover:bg-emerald-600" : "bg-[#3c4048] hover:bg-[#4a4e57]"}`}
          >
            {screenPending ? <LoaderCircle size={21} className="animate-spin" /> : isScreenShareEnabled ? <MonitorOff size={21} /> : <MonitorUp size={21} />}
          </button>
          {signControl}
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-nowrap sm:gap-3">
            <button
              title="Leave meeting"
              aria-label={leaving ? "Leaving meeting" : "Leave meeting"}
              disabled={leaving}
              onClick={onLeave}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-red-700 transition-colors hover:bg-red-600 disabled:opacity-50 cursor-pointer"
            >
              {leaving ? (
                <LoaderCircle size={21} className="animate-spin" />
              ) : (
                <PhoneOff size={21} />
              )}
            </button>
            <div ref={endControlRef} className="contents" />
          </div>
        </div>

        {/* 3-dot / cross toggle: shudhu small device-e */}
        <button
          type="button"
          aria-label={open ? "Close controls" : "Open controls"}
          aria-expanded={open}
          aria-controls="meeting-controls-panel"
          onClick={() => setOpen((prev) => !prev)}
          className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#24262d]/95 shadow-2xl backdrop-blur transition-colors hover:bg-[#3c4048] sm:hidden"
        >
          <span className="relative size-5">
            <MoreVertical
              size={20}
              className={cn(
                "absolute inset-0 transition-all duration-300",
                open ? "rotate-90 opacity-0" : "rotate-0 opacity-100",
              )}
            />
            <X
              size={20}
              className={cn(
                "absolute inset-0 transition-all duration-300",
                open ? "rotate-0 opacity-100" : "-rotate-90 opacity-0",
              )}
            />
          </span>
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="absolute bottom-1 left-16 w-max max-w-[calc(100vw-5rem)] rounded-lg bg-[#24262d] px-3 py-2 text-sm text-amber-200 sm:static sm:mt-3 sm:w-auto sm:max-w-none sm:bg-transparent sm:p-0 sm:text-base"
        >
          {error}
        </p>
      )}
    </footer>
  );
}
