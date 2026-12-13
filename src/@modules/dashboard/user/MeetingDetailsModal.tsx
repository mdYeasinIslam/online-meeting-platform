"use client";
import { Component, useEffect, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { CalendarDays, Clock3, FileVideo, Users, X } from "lucide-react";
import { api } from "@/src/@libs/api/client";
import { useAuth } from "@/src/@modules/auth/context/AuthProvider";
import type { PageMetadata } from "../shared/pagination";
import { meetingDurationLabel } from "./meeting-duration";

type Participant = {
  displayName: string;
  participantType: "authenticated" | "guest";
  email?: string;
  sessionCount: number;
  joinedAt: string;
  leftAt: string | null;
  durationSeconds: number | null;
  incomplete: boolean;
  leaveReason: string | null;
};
type Details = Omit<PageMetadata, "total"> & { total: number } & {
  meeting: {
    roomId: string;
    title: string;
    hostUserId: string;
    status: "active" | "ending" | "ended";
    createdAt: string;
    startedAt: string | null;
    endedAt: string | null;
    maxParticipants: number;
    host: { displayName: string; email?: string } | null;
  };
  participants: Participant[];
  attendance: { state: "available" | "unavailable"; coverage: "unknown" };
  totalParticipants: number | null;
  participantSessions: number | null;
  participantCounts: { authenticated?: number; guest?: number } | null;
  recording: {
    id: string;
    title: string;
    status: string;
    createdAt: string;
    startedAt: string | null;
    endedAt: string | null;
    durationSeconds: number | null;
  } | null;
};
type DetailsResponse = Omit<Partial<Details>, "meeting"> & {
  meeting?: Partial<Details["meeting"]> | null;
};

function normalizeDetails(value: DetailsResponse): Details | null {
  if (!value || !value.meeting) return null;
  const meeting = value.meeting;
  return {
    page: value.page ?? 1,
    pageSize: value.pageSize ?? 8,
    hasMore: value.hasMore ?? false,
    total: value.total ?? 0,
    participants: value.participants ?? [],
    attendance: value.attendance ?? { state: "unavailable", coverage: "unknown" },
    totalParticipants: value.totalParticipants ?? null,
    participantSessions: value.participantSessions ?? null,
    participantCounts: value.participantCounts ?? null,
    recording: value.recording ?? null,
    meeting: {
      roomId: meeting.roomId ?? "",
      title: meeting.title ?? "Meeting details",
      hostUserId: meeting.hostUserId ?? "",
      status: meeting.status ?? "ended",
      createdAt: meeting.createdAt ?? "",
      startedAt: meeting.startedAt ?? null,
      endedAt: meeting.endedAt ?? null,
      maxParticipants: meeting.maxParticipants ?? 0,
      host: meeting.host ?? null,
    },
  };
}

function date(value: string | null | undefined) {
  if (!value) return "Unavailable";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Unavailable"
    : parsed.toLocaleString();
}
function duration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0)
    return "Unavailable";
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours
    ? `${hours} hour${hours === 1 ? "" : "s"}${minutes ? ` ${minutes} minute${minutes === 1 ? "" : "s"}` : ""}`
    : `${minutes} minute${minutes === 1 ? "" : "s"}`;
}
function statusLabel(status: Details["meeting"]["status"]) {
  return status === "active"
    ? "In progress"
    : status === "ending"
      ? "Ending"
      : "Ended";
}
export default function MeetingDetailsModal({
  roomId,
  onClose,
}: {
  roomId: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Details>();
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const controller = new AbortController();
    void api<DetailsResponse>(
      `/dashboard/meetings/${encodeURIComponent(roomId)}?page=${page}`,
      { signal: controller.signal },
    )
      .then((value) => {
        const normalized = normalizeDetails(value);
        if (!normalized) {
          setError("Unexpected response from the server.");
          return;
        }
        setError("");
        setResult(normalized);
      })
      .catch((failure) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load meeting details.",
          );
      });
    return () => controller.abort();
  }, [roomId, page]);
  useEffect(() => {
    if (!result || result.meeting.status === "ended") return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [result]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-dashboard-overlay)]/80 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="meeting-details-title"
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) text-(--color-dashboard-text-primary) shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[var(--color-dashboard-divider)] px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--color-dashboard-text-muted)]">
              Meeting details
            </p>
            <h2
              id="meeting-details-title"
              className="mt-1 text-xl font-semibold"
            >
              {result?.meeting.title ?? "Loading meeting…"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close meeting details"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--color-dashboard-text-secondary)] hover:bg-[var(--color-dashboard-input)] hover:text-[var(--color-dashboard-text-primary)] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>
        <MeetingDetailsErrorBoundary onClose={onClose}>
          <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-7">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-800/60 bg-red-950/30 p-4 text-red-200"
            >
              {error}
            </div>
          ) : !result ? (
            <p
              role="status"
              className="py-12 text-center text-[var(--color-dashboard-text-secondary)]"
            >
              Loading meeting details…
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Stat
                  icon={<Users size={17} />}
                  label="Total participants"
                  value={
                    result.totalParticipants == null
                      ? "Unavailable"
                      : String(result.totalParticipants)
                  }
                />
                <Stat
                  icon={<Users size={17} />}
                  label="Authenticated"
                  value={
                    result.participantCounts == null
                      ? "Unavailable"
                      : String(result.participantCounts.authenticated ?? 0)
                  }
                />
                <Stat
                  icon={<Users size={17} />}
                  label="Guests"
                  value={
                    result.participantCounts == null
                      ? "Unavailable"
                      : String(result.participantCounts.guest ?? 0)
                  }
                />
                <Stat
                  icon={<Users size={17} />}
                  label="Participant sessions"
                  value={
                    result.participantSessions == null
                      ? "Unavailable"
                      : String(result.participantSessions)
                  }
                />
                <Stat
                  icon={<Clock3 size={17} />}
                  label="Meeting duration"
                  value={meetingDurationLabel(result.meeting, now)}
                />
              </div>
              <div className="mt-2 grid gap-4 rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-input)] p-4 sm:grid-cols-2">
                <Info label="Meeting ID" value={result.meeting.roomId} />
                <Info
                  label="Status"
                  value={
                    <span className="rounded-full bg-[var(--color-dashboard-teal-secondary)]/25 px-2.5 py-1 text-xs font-medium text-[var(--color-dashboard-success)]">
                      {statusLabel(result.meeting.status)}
                    </span>
                  }
                />
                <Info
                  icon={<CalendarDays size={15} />}
                  label="Created"
                  value={date(result.meeting.createdAt)}
                />
                {/* <Info
                  icon={<CalendarDays size={15} />}
                  label="Started"
                  value={date(result.meeting.startedAt)}
                /> */}
                <Info
                  icon={<CalendarDays size={15} />}
                  label="Ended"
                  value={
                    result.meeting.endedAt
                      ? date(result.meeting.endedAt)
                      : "Not ended yet"
                  }
                />
                <Info
                  label="Host"
                  value={
                    result.meeting.host
                      ? `${result.meeting.host.displayName}${result.meeting.host.email ? ` · ${result.meeting.host.email}` : ""}`
                      : "Unavailable"
                  }
                />
                <Info
                  label="Capacity"
                  value={`${result.meeting.maxParticipants} participants`}
                />
              </div>
              <div className="mt-5 flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">Participants</h3>
                <span className="text-sm text-[var(--color-dashboard-text-secondary)]">
                  {result.attendance.state === "unavailable"
                    ? "Attendance history unavailable"
                    : `${result.total} recorded sessions`}
                </span>
              </div>
              <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--color-dashboard-border)]">
                <table className="min-w-[800px] w-full text-left text-sm">
                  <thead className="bg-[var(--color-dashboard-input)] text-[var(--color-dashboard-text-secondary)]">
                    <tr>
                      {[
                        "Participant",
                        "Authentication",
                        "Sessions",
                        "Joined",
                        "Left",
                        "Duration",
                      ].map((label) => (
                        <th key={label} className="px-4 py-3 font-medium">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.participants.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-[var(--color-dashboard-text-secondary)]"
                        >
                          {result.attendance.state === "unavailable"
                            ? "Attendance data is unavailable for this meeting."
                            : "No participant records."}
                        </td>
                      </tr>
                    ) : (
                      result.participants.map((participant, index) => (
                        <tr
                          key={`${participant.joinedAt}-${participant.displayName}-${index}`}
                          className="border-t border-[var(--color-dashboard-border)]"
                        >
                          <td className="px-4 py-3 font-medium">
                            {participant.displayName}
                            {participant.participantType ===
                              "authenticated" && (
                              <span className="block text-xs font-normal text-[var(--color-dashboard-text-secondary)]">
                                {participant.email ?? "Email unavailable"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-1 text-xs ${participant.participantType === "authenticated" ? "bg-[var(--color-dashboard-teal-secondary)]/25 text-[var(--color-dashboard-success)]" : "bg-amber-900/40 text-amber-200"}`}
                            >
                              {participant.participantType === "authenticated"
                                ? "Authenticated"
                                : "Guest"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[var(--color-dashboard-text-secondary)]">
                            {participant.sessionCount}
                          </td>
                          <td className="px-4 py-3 text-[var(--color-dashboard-text-secondary)]">
                            {date(participant.joinedAt)}
                          </td>
                          <td className="px-4 py-3 text-[var(--color-dashboard-text-secondary)]">
                            {date(participant.leftAt)}
                          </td>
                          <td className="px-4 py-3 text-[var(--color-dashboard-text-secondary)]">
                            {duration(participant.durationSeconds)}
                            {participant.incomplete ? " · incomplete" : ""}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {result.total > result.pageSize && (
                <div className="mt-4 flex items-center justify-end gap-3 text-sm">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => value - 1)}
                    className="rounded-lg border border-[var(--color-dashboard-border)] px-3 py-2 text-[var(--color-dashboard-text-secondary)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="rounded-lg bg-[var(--color-dashboard-border)] px-3 py-2">
                    Page {page} of {Math.ceil(result.total / result.pageSize)}
                  </span>
                  <button
                    type="button"
                    disabled={!result.hasMore}
                    onClick={() => setPage((value) => value + 1)}
                    className="rounded-lg border border-[var(--color-dashboard-border)] px-3 py-2 text-[var(--color-dashboard-text-secondary)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
              <div className="mt-5 rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-input)] p-4">
                <div className="flex items-center gap-2 font-semibold">
                  <FileVideo
                    size={18}
                    className="text-[var(--color-dashboard-success)]"
                  />{" "}
                  Recording
                </div>
                {result.recording ? (
                  <p className="mt-2 text-sm text-(--color-dashboard-text-secondary)">
                    {result.recording.title} · {result.recording.status} ·
                    created {date(result.recording.createdAt)}
                    {user?.id === result.meeting.hostUserId &&
                    result.recording.status === "completed" ? (
                      <button
                        type="button"
                        className="ml-3 text-(--color-dashboard-success) underline cursor-pointer"
                        onClick={() =>
                          void api<{ url: string }>(
                            `/recordings/${result.recording?.id}/access`,
                            { method: "POST", body: { download: false } },
                          ).then((value) =>
                            window.open(
                              value.url,
                              "_blank",
                              "noopener,noreferrer",
                            ),
                          )
                        }
                      >
                        Watch recording
                      </button>
                    ) : null}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-[var(--color-dashboard-text-secondary)]">
                    No recording available.
                  </p>
                )}
              </div>
            </>
          )}
          </div>
        </MeetingDetailsErrorBoundary>
      </section>
    </div>
  );
}

class MeetingDetailsErrorBoundary extends Component<
  { children: ReactNode; onClose: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Meeting details render error", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-7" role="alert">
          <p>Something went wrong while showing this meeting.</p>
          <button
            type="button"
            onClick={this.props.onClose}
            className="mt-4 rounded-lg border border-[var(--color-dashboard-border)] px-3 py-2 cursor-pointer"
          >
            Close
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-(--color-dashboard-border) bg-(--color-dashboard-input) p-4">
      <div className="flex items-start gap-2 text-[var(--color-dashboard-text-secondary)]">
        {icon}
        <span className="text-xs uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 text-lg font-semibold">{value}</p>
    </div>
  );
}
function Info({
  icon,
  label,
  value,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <div>
      <p className="flex items-center gap-1 text-xs uppercase tracking-wide text-[var(--color-dashboard-text-muted)]">
        {icon}
        {label}
      </p>
      <div className="mt-1 break-words text-sm">{value}</div>
    </div>
  );
}
