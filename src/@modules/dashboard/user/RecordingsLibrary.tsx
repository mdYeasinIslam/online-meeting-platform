"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { api } from "@/src/@libs/api/client";
import Pagination from "../shared/Pagination";
import type { PageMetadata } from "../shared/pagination";
import { InlineLoading } from "../shared/DashboardLoading";

type Recording = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  startedAt: string | null;
  durationSeconds: number | null;
};
type RecordingPage = PageMetadata & { recordings: Recording[] };
type PlayingRecording = { id: string; url: string };

const ACTIVE_STATUSES = new Set(["starting", "recording", "processing"]);

export default function RecordingsLibrary() {
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [metadata, setMetadata] = useState<PageMetadata>();
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [playing, setPlaying] = useState<PlayingRecording | null>(null);
  const [expiredId, setExpiredId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Recording | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteButtons = useRef(new Map<string, HTMLButtonElement>());
  const playDialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const watchButtons = useRef(new Map<string, HTMLButtonElement>());
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const loadRecordings = useCallback(
    async (targetPage: number, quiet = false) => {
      if (inFlight.current) return;
      inFlight.current = true;
      if (!quiet) setLoading(true);
      try {
        const result = await api<RecordingPage>(
          `/recordings?page=${targetPage}`,
        );
        if (!mounted.current) return;
        setRecordings(result.recordings);
        setMetadata(result);
        setLoadError("");
        setLoaded(true);
      } catch (failure) {
        if (!mounted.current) return;
        setLoadError(
          failure instanceof Error
            ? failure.message
            : "Unable to load recordings.",
        );
        setLoaded(true);
      } finally {
        inFlight.current = false;
        if (mounted.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    mounted.current = true;
    void loadRecordings(page);
    return () => {
      mounted.current = false;
    };
  }, [loadRecordings, page, retryCount]);

  const hasActiveRecording = recordings.some((recording) =>
    ACTIVE_STATUSES.has(recording.status),
  );
  useEffect(() => {
    if (!hasActiveRecording) return;
    const timer = window.setInterval(() => {
      void loadRecordings(page, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasActiveRecording, loadRecordings, page]);

  function closeDeleteDialog() {
    if (busyId === deleteTarget?.id) return;
    const id = deleteTarget?.id;
    deleteDialog.current?.close();
    setDeleteTarget(null);
    setDeleteError("");
    if (id) window.setTimeout(() => deleteButtons.current.get(id)?.focus(), 0);
  }

  function openDeleteDialog(recording: Recording) {
    if (ACTIVE_STATUSES.has(recording.status) || busyId) return;
    setDeleteTarget(recording);
    setDeleteError("");
    deleteDialog.current?.showModal();
  }

  function closePlayer() {
    const id = playing?.id;
    video.current?.pause();
    video.current?.removeAttribute("src");
    video.current?.load();
    playDialog.current?.close();
    setPlaying(null);
    setExpiredId(null);
    if (id) window.setTimeout(() => watchButtons.current.get(id)?.focus(), 0);
  }

  useEffect(() => {
    if (playing && !playDialog.current?.open) playDialog.current?.showModal();
  }, [playing]);

  useEffect(() => {
    if (!deleteTarget && !playing) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [deleteTarget, playing]);

  async function confirmDelete() {
    const recording = deleteTarget;
    if (!recording || busyId) return;
    setBusyId(recording.id);
    setDeleteError("");
    try {
      await api(`/recordings/${encodeURIComponent(recording.id)}/delete`, {
        method: "POST",
        body: {},
      });
      if (playing?.id === recording.id) {
        video.current?.pause();
        video.current?.removeAttribute("src");
        video.current?.load();
        playDialog.current?.close();
        setPlaying(null);
      }
      setExpiredId((current) => (current === recording.id ? null : current));
      deleteDialog.current?.close();
      setDeleteTarget(null);
      if (recordings.length === 1 && page > 1)
        setPage((current) => current - 1);
      else {
        setRecordings((current) =>
          current.filter((item) => item.id !== recording.id),
        );
        void loadRecordings(page, true);
      }
      toast.success("Recording deleted.");
      window.setTimeout(
        () => deleteButtons.current.get(recording.id)?.focus(),
        0,
      );
    } catch (failure) {
      setDeleteError(
        failure instanceof Error
          ? failure.message
          : "Recording deletion failed.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function recordingAction(
    recording: Recording,
    action: "watch" | "download",
  ) {
    if (busyId) return;

    setBusyId(recording.id);
    try {
      const result = await api<{ url: string }>(
        `/recordings/${encodeURIComponent(recording.id)}/access`,
        { method: "POST", body: { download: action === "download" } },
      );
      if (action === "watch") {
        setExpiredId(null);
        setPlaying({ id: recording.id, url: result.url });
      } else {
        window.open(result.url, "_blank", "noopener,noreferrer");
      }
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : "Recording action failed.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      id="recordings"
      className="my-6 rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-5 sm:p-6"
      aria-label="Recordings"
    >
      <h2 className="text-xl font-semibold text-(--color-dashboard-text-primary)">
        Recordings library
      </h2>

      {loadError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-800 p-3 text-red-200"
        >
          <p>{loadError}</p>
          <button
            type="button"
            className="mt-2 rounded border border-current px-3 py-1.5 underline cursor-pointer"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {!loaded && loading ? (
        <p
          role="status"
          className="mt-5 text-(--color-dashboard-text-secondary)"
        >
          <InlineLoading label="Loading recordings" />
        </p>
      ) : loadError && recordings.length === 0 ? null : recordings.length ===
        0 ? (
        <p className="mt-5 text-(--color-dashboard-text-secondary)">
          No saved recordings.
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {recordings.map((recording) => {
            const completed = recording.status === "completed";
            const active = ACTIVE_STATUSES.has(recording.status);
            return (
              <li
                key={recording.id}
                className="rounded-xl border border-(--color-dashboard-border) bg-(--color-dashboard-input) p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-(--color-dashboard-text-primary)">
                        {recording.title}
                      </p>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs capitalize ${
                          completed
                            ? "border-emerald-700 text-emerald-300"
                            : active
                              ? "border-amber-700 text-amber-200"
                              : "border-(--color-dashboard-border) text-(--color-dashboard-text-secondary)"
                        }`}
                      >
                        {recording.status}
                      </span>
                    </div>
                    <p className="text-sm text-(--color-dashboard-text-secondary)">
                      {new Date(
                        recording.startedAt ?? recording.createdAt,
                      ).toLocaleString()}
                      {" · "}
                      {recording.durationSeconds == null
                        ? "Duration unavailable"
                        : `${Math.floor(recording.durationSeconds / 60)}:${String(Math.floor(recording.durationSeconds % 60)).padStart(2, "0")}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!completed || busyId === recording.id}
                      ref={(button) => {
                        if (button)
                          watchButtons.current.set(recording.id, button);
                        else watchButtons.current.delete(recording.id);
                      }}
                      onClick={() => void recordingAction(recording, "watch")}
                      className="rounded-lg border border-(--color-dashboard-border) px-3 py-1.5 text-(--color-dashboard-text-soft) hover:border-(--color-primary-500) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Watch
                    </button>
                    <button
                      type="button"
                      disabled={!completed || busyId === recording.id}
                      onClick={() =>
                        void recordingAction(recording, "download")
                      }
                      className="rounded-lg border border-(--color-dashboard-border) px-3 py-1.5 text-(--color-dashboard-text-soft) hover:border-(--color-primary-500) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Download
                    </button>
                    <button
                      type="button"
                      disabled={busyId === recording.id || active}
                      ref={(button) => {
                        if (button)
                          deleteButtons.current.set(recording.id, button);
                        else deleteButtons.current.delete(recording.id);
                      }}
                      onClick={() => openDeleteDialog(recording)}
                      className="rounded-lg border border-red-700 px-3 py-1.5 text-red-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <dialog
        ref={deleteDialog}
        aria-labelledby="delete-recording-title"
        aria-describedby="delete-recording-description"
        onCancel={(event) => {
          event.preventDefault();
          if (!busyId) closeDeleteDialog();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !busyId)
            closeDeleteDialog();
        }}
        className="m-auto w-full max-w-md rounded-2xl border border-(--color-primary-400)/40 bg-(--color-primary-900) p-5 text-white shadow-2xl backdrop:bg-black/70 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 rounded-full bg-red-700/20 p-2 text-red-400"
            aria-hidden="true"
          >
            <AlertTriangle size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h2 id="delete-recording-title" className="text-lg font-semibold">
                Delete recording?
              </h2>
              <button
                type="button"
                aria-label="Close delete dialog"
                disabled={!!busyId}
                onClick={closeDeleteDialog}
                className="rounded p-1 text-slate-300 hover:bg-(--color-primary-800) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X size={19} />
              </button>
            </div>
            <p className="mt-3 truncate font-medium">{deleteTarget?.title}</p>
            <p className="mt-1 text-sm text-slate-300">
              {deleteTarget &&
                new Date(deleteTarget.createdAt).toLocaleString()}{" "}
              {" · "}
              {deleteTarget?.durationSeconds == null
                ? "Duration unavailable"
                : `${Math.floor(deleteTarget.durationSeconds / 60)}:${String(Math.floor(deleteTarget.durationSeconds % 60)).padStart(2, "0")}`}
            </p>
            <p
              id="delete-recording-description"
              className="mt-4 text-sm text-red-200"
            >
              This permanently deletes the video and all stored versions. This
              cannot be undone.
            </p>
            {deleteError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-700/70 bg-red-950/30 p-3 text-sm text-red-200"
              >
                <p>{deleteError}</p>
                <button
                  type="button"
                  onClick={() => void confirmDelete()}
                  className="mt-2 underline cursor-pointer disabled:cursor-not-allowed"
                  disabled={!!busyId}
                >
                  Retry
                </button>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={!!busyId}
                onClick={closeDeleteDialog}
                className="rounded-lg border border-(--color-primary-400)/50 px-4 py-2 text-slate-200 hover:bg-(--color-primary-800) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!!busyId}
                onClick={() => void confirmDelete()}
                className="flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyId === deleteTarget?.id && (
                  <Loader2
                    size={16}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                )}
                {busyId === deleteTarget?.id ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      </dialog>
      {playing && (
        <dialog
          ref={playDialog}
          aria-labelledby="watch-recording-title"
          onCancel={(event) => {
            event.preventDefault();
            closePlayer();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closePlayer();
          }}
          className="m-auto flex max-h-[80vh] w-full max-w-4xl flex-col rounded-2xl border border-(--color-primary-400)/40 bg-(--color-primary-900) p-4 text-white shadow-2xl backdrop:bg-black/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="watch-recording-title"
                className="truncate text-lg font-semibold"
              >
                {playing
                  ? recordings.find((item) => item.id === playing.id)?.title
                  : "Recording"}
              </h2>
              <p className="text-sm capitalize text-slate-300">
                {playing
                  ? recordings.find((item) => item.id === playing.id)?.status
                  : ""}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close video player"
              onClick={closePlayer}
              className="rounded p-2 text-slate-200 hover:bg-(--color-primary-800) cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
          {playing && expiredId === playing.id ? (
            <div
              className="mt-5 rounded-lg border border-amber-700/60 bg-amber-950/30 p-4 text-amber-100"
              role="alert"
            >
              <p>Playback link expired.</p>
              <button
                type="button"
                disabled={busyId === playing.id}
                onClick={() => {
                  const target = recordings.find(
                    (item) => item.id === playing.id,
                  );
                  if (target) void recordingAction(target, "watch");
                }}
                className="mt-3 rounded-lg border border-(--color-primary-400)/50 px-3 py-2 text-sm hover:bg-(--color-primary-800) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyId === playing.id ? "Loading…" : "Get fresh link"}
              </button>
            </div>
          ) : (
            <video
              ref={video}
              key={playing?.url}
              controls
              autoPlay
              playsInline
              preload="metadata"
              src={playing?.url}
              onError={() => {
                if (!playing) return;
                setExpiredId(playing.id);
                toast.error(
                  "Playback link expired. Get a fresh link to watch.",
                );
              }}
              className="mt-4 max-h-[calc(80vh-7rem)] w-full rounded-lg bg-black"
            />
          )}
        </dialog>
      )}

      {loaded && recordings.length > 0 && (
        <Pagination
          page={page}
          metadata={metadata}
          loading={loading}
          onPage={setPage}
        />
      )}
    </section>
  );
}
