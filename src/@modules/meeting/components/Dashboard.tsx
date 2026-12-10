"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/src/@libs/api/client";
import { useAuth } from "@/src/@modules/auth/context/AuthProvider";
import CreateMeetingForm from "./CreateMeetingForm";
import JoinMeetingForm from "./JoinMeetingForm";
import EndMeetingControl from "./EndMeetingControl";
import CopyInviteButton from "./CopyInviteButton";
import type { MeetingList } from "../types";
import toast from "react-hot-toast";
import { InlineLoading } from "@/src/@modules/dashboard/shared/DashboardLoading";
type RecordingItem = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  startedAt: string | null;
  durationSeconds: number | null;
};
export default function Dashboard() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<MeetingList | null>(null);
  const [error, setError] = useState("");
  const [recordings, setRecordings] = useState<RecordingItem[] | null>(null);
  const [playing, setPlaying] = useState<{ id: string; url: string } | null>(
    null,
  );
  const [recordingBusy, setRecordingBusy] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void api<MeetingList>(`/meetings?page=${page}`, {
      signal: controller.signal,
    })
      .then(setData)
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error ? error.message : "Unable to load meetings.",
          );
      });
    return () => controller.abort();
  }, [page, retry]);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ recordings: RecordingItem[] }>("/recordings", {
      signal: controller.signal,
    })
      .then((result) => setRecordings(result.recordings))
      .catch(() => {
        if (!controller.signal.aborted) setRecordings([]);
      });
    return () => controller.abort();
  }, [retry]);
  async function recordingAction(
    id: string,
    action: "watch" | "download" | "delete",
  ) {
    if (recordingBusy) return;
    if (
      action === "delete" &&
      !window.confirm(
        "Permanently delete this recording and all stored versions?",
      )
    )
      return;
    setRecordingBusy(id);
    try {
      if (action === "delete") {
        await api(`/recordings/${id}/delete`, { method: "POST", body: {} });
        setRecordings((rows) => (rows ?? []).filter((row) => row.id !== id));
        if (playing?.id === id) setPlaying(null);
        toast.success("Recording deleted.");
      } else {
        const result = await api<{ url: string }>(`/recordings/${id}/access`, {
          method: "POST",
          body: { download: action === "download" },
        });
        if (action === "watch") setPlaying({ id, url: result.url });
        else window.open(result.url, "_blank", "noopener,noreferrer");
      }
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : "Recording action failed.",
      );
    } finally {
      setRecordingBusy(null);
    }
  }
  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold">Your meetings</h1>
      <p className="mt-3">Welcome, {user?.displayName}.</p>
      <section
        id="recordings"
        className="my-6 scroll-mt-24"
        aria-label="Recordings"
      >
        <h2 className="text-xl font-semibold">Recordings</h2>
        {!recordings ? (
          <p role="status" className="mt-3"><InlineLoading label="Loading recordings" /></p>
        ) : recordings.length === 0 ? (
          <p className="mt-3 text-slate-400">No saved recordings.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {recordings.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-slate-700 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{item.title}</p>
                    <p className="text-sm text-slate-400">
                      {new Date(
                        item.startedAt ?? item.createdAt,
                      ).toLocaleString()}{" "}
                      ·{" "}
                      {item.durationSeconds == null
                        ? "Duration unavailable"
                        : `${Math.floor(item.durationSeconds / 60)}:${String(Math.floor(item.durationSeconds % 60)).padStart(2, "0")}`}{" "}
                      · {item.status}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      disabled={
                        recordingBusy === item.id || item.status !== "completed"
                      }
                      onClick={() => void recordingAction(item.id, "watch")}
                      className="rounded border px-3 py-1.5 disabled:opacity-50"
                    >
                      Watch
                    </button>
                    <button
                      disabled={
                        recordingBusy === item.id || item.status !== "completed"
                      }
                      onClick={() => void recordingAction(item.id, "download")}
                      className="rounded border px-3 py-1.5 disabled:opacity-50"
                    >
                      Download
                    </button>
                    <button
                      disabled={
                        recordingBusy === item.id ||
                        item.status === "starting" ||
                        item.status === "recording" ||
                        item.status === "processing"
                      }
                      onClick={() => void recordingAction(item.id, "delete")}
                      className="rounded border border-red-700 px-3 py-1.5 text-red-200 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {playing?.id === item.id && (
                  <video
                    key={playing.url}
                    controls
                    playsInline
                    preload="metadata"
                    src={playing.url}
                    onError={() => {
                      setPlaying(null);
                      toast.error(
                        "Playback link expired. Select Watch to refresh it.",
                      );
                    }}
                    className="mt-4 max-h-[60vh] w-full rounded-lg bg-black"
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="flex  items-end gap-x-">
        <CreateMeetingForm />
        <JoinMeetingForm />
      </div>
      <h2 className="text-xl font-semibold">Meetings you host</h2>
      {error ? (
        <div role="alert" className="my-4">
          <p>{error}</p>
          <button
            className="mt-2 rounded border p-2"
            onClick={() => {
              setError("");
              setData(null);
              setRetry((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !data ? (
        <p role="status" className="my-4"><InlineLoading label="Loading meetings" /></p>
      ) : (
        <>
          {!data.meetings.length && (
            <p className="my-4 text-slate-400">
              No meetings on this page. Create a meeting to get an invitation
              link.
            </p>
          )}
          <ul className="my-4 space-y-3">
            {data.meetings.map((meeting) => (
              <li
                key={meeting.roomId}
                className="flex flex-wrap justify-between gap-4 rounded-xl border border-slate-700 p-4"
              >
                <div>
                  <Link
                    className="font-semibold underline"
                    href={`/meeting/${meeting.roomId}`}
                  >
                    {meeting.title}
                  </Link>
                  <p className="mt-1 text-sm text-slate-400">
                    {meeting.status} · Up to {meeting.maxParticipants}{" "}
                    participants
                  </p>
                </div>
                {meeting.status === "active" && (
                  <CopyInviteButton roomId={meeting.roomId} />
                )}
                {meeting.status === "ending" && (
                  <EndMeetingControl
                    roomId={meeting.roomId}
                    onEnded={() => setRetry((value) => value + 1)}
                  />
                )}
              </li>
            ))}
          </ul>
          <div className="flex gap-4">
            <button
              disabled={page === 1}
              onClick={() => {
                setData(null);
                setPage((value) => value - 1);
              }}
              className="disabled:opacity-40"
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              disabled={!data.hasMore}
              onClick={() => {
                setData(null);
                setPage((value) => value + 1);
              }}
              className="disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
