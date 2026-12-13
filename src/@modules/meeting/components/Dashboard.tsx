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
import { InlineLoading } from "@/src/@modules/dashboard/shared/DashboardLoading";
import { Bell, CalendarDays, HelpCircle, Search } from "lucide-react";
import JoinMeetingFormCopy from "./updated/JoinMeetingFormCopy";
import RecordingsLibrary from "@/src/@modules/dashboard/user/RecordingsLibrary";
export default function Dashboard() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<MeetingList | null>(null);
  const [error, setError] = useState("");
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
  return (
    <section className="mx-auto min-h-full max-w-310 text-slate-100">
      <div className="-mx-5 -mt-5 mb-10 flex h-17.5 items-center justify-between border-b border-(--color-dashboard-divider) bg-(--color-dashboard-header) px-5 md:-mx-8 md:-mt-8 md:px-8">
        <div className="flex items-center gap-3 text-sm text-(--color-dashboard-text-secondary)">
          <span>Workspace</span>
          <span className="text-(--color-dashboard-text-muted)">/</span>
          <span className="font-semibold text-(--color-dashboard-text-primary)">
            Dashboard
          </span>
        </div>
        <div className="hidden items-center gap-4 sm:flex">
          <label className="relative hidden lg:block">
            <Search
              aria-hidden="true"
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-(--color-dashboard-text-muted)"
            />
            <input
              aria-label="Search meetings and recordings"
              placeholder="Search meetings, recordings…"
              className="h-11 w-64 rounded-xl border border-(--color-dashboard-border) bg-(--color-dashboard-input) pl-10 pr-4 text-sm text-(--color-dashboard-text-primary) outline-none placeholder:text-(--color-dashboard-text-muted) focus:border-(--color-primary-500) focus:ring-2 focus:ring-(--color-primary-500)/20"
            />
          </label>
          <button
            type="button"
            aria-label="Notifications"
            className="rounded-lg p-2 text-(--color-dashboard-text-secondary) hover:bg-(--color-dashboard-card) hover:text-(--color-dashboard-text-primary) cursor-pointer"
          >
            <Bell size={19} />
          </button>
          <button
            type="button"
            aria-label="Help"
            className="rounded-lg p-2 text-(--color-dashboard-text-secondary) hover:bg-(--color-dashboard-card) hover:text-(--color-dashboard-text-primary) cursor-pointer"
          >
            <HelpCircle size={19} />
          </button>
        </div>
      </div>

      <header className="mb-9">
        <h1 className="text-4xl font-bold tracking-tight text-(--color-dashboard-text-primary)">
          Your meetings
        </h1>
        <p className="mt-2 text-lg text-(--color-dashboard-text-secondary)">
          Welcome, {user?.displayName}.
        </p>
      </header>

      <section
        className="relative mb-8 overflow-hidden rounded-2xl border border-(--color-dashboard-teal-secondary)/70 bg-(--color-dashboard-form) p-6 shadow-[inset_0_3px_0_var(--color-primary-500)] sm:p-8"
        aria-label="Create or join a meeting"
      >
        <div className="max-w-3xl">
          <h2 className="mb-1 text-lg font-semibold text-(--color-dashboard-text-primary)">
            Start a meeting
          </h2>
          <p className="mb-4 text-sm text-(--color-dashboard-text-secondary)">
            Create a new room or join an existing invitation.
          </p>
          <div className="flex flex-wrap items-end gap-4">
            <CreateMeetingForm />
            <JoinMeetingForm/>
          </div>
        </div>
      </section>

      <RecordingsLibrary />
      <section
        className="rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-6 sm:p-8"
        aria-label="Meetings you host"
      >
        <div className="mb-6 flex items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-xl border border-(--color-dashboard-teal-secondary)/60 bg-(--color-primary-500)/10 text-(--color-dashboard-success)">
            <CalendarDays size={22} />
          </span>
          <h2 className="text-2xl font-semibold text-(--color-dashboard-text-primary)">
            Meetings you host
          </h2>
        </div>
        {error ? (
          <div role="alert" className="my-4">
            <p className="text-red-200">{error}</p>
            <button
              className="mt-3 rounded-lg border border-(--color-dashboard-border) px-3 py-2 cursor-pointer"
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
          <p
            role="status"
            className="my-6 text-(--color-dashboard-text-secondary)"
          >
            <InlineLoading label="Loading meetings" />
          </p>
        ) : (
          <>
            {!data.meetings.length && (
              <p className="my-6 text-(--color-dashboard-text-secondary)">
                No meetings on this page. Create a meeting to get an invitation
                link.
              </p>
            )}
            <ul className="my-6 space-y-3">
              {data.meetings?.slice(0, 5).map((meeting) => (
                <li
                  key={meeting.roomId}
                  className="flex flex-wrap justify-between gap-4 rounded-xl border border-(--color-dashboard-border) bg-(--color-dashboard-input) p-4"
                >
                  <div>
                    <Link
                      className="font-semibold text-(--color-dashboard-text-primary) underline decoration-(--color-primary-500) decoration-2 underline-offset-4"
                      href={`/dashboard/meetings`}
                      // href={`/meeting/${meeting.roomId}`}
                    >
                      {meeting.title}
                    </Link>
                    <p className="mt-1 text-sm text-(--color-dashboard-text-secondary)">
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
            {(data.hasMore || page > 1) && (
              <div className="flex justify-end gap-3 border-t border-(--color-dashboard-divider) pt-5 text-sm">
                <button
                  disabled={page === 1}
                  onClick={() => {
                    setData(null);
                    setPage((value) => value - 1);
                  }}
                  className="rounded-lg border border-transparent px-3 py-2 text-(--color-dashboard-text-secondary) hover:border-(--color-dashboard-border) cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="rounded-lg bg-(--color-dashboard-border) px-4 py-2 font-medium text-(--color-dashboard-text-primary)">
                  Page {page}
                </span>
                <button
                  disabled={!data.hasMore}
                  onClick={() => {
                    setData(null);
                    setPage((value) => value + 1);
                  }}
                  className="rounded-lg border border-transparent px-3 py-2 text-(--color-dashboard-text-secondary) hover:border-(--color-dashboard-border) cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </section>
  );
}
