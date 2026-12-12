"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/src/@libs/api/client";
import { parseMeetingInput } from "../join-input";
import type { Meeting } from "../types";

export default function JoinMeetingForm() {
  const router = useRouter();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState("");

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => () => request.current?.abort(), []);

  function close() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setError("");
    setSignIn("");
    setOpen(false);
    trigger.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    setError("");
    setSignIn("");
    const parsed = parseMeetingInput(value);
    if (parsed.error !== undefined) {
      setError(parsed.error);
      input.current?.focus();
      return;
    }
    const destination = `/meeting/${parsed.roomId}`;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const { meeting } = await api<{ meeting: Meeting }>(
        `/meetings/${parsed.roomId}`,
        {
          signal: controller.signal,
          // The global expired-session handler would return to the dashboard.
          // Instead show a sign-in link carrying this intended meeting route.
          notifyExpired: false,
        },
      );
      if (controller.signal.aborted) return;
      if (!meeting || meeting.roomId !== parsed.roomId)
        throw new Error("Invalid meeting response");
      if (meeting.status === "ended" || meeting.status === "ending") throw new ApiError(410, "Meeting unavailable", meeting.status === "ending" ? "MEETING_ENDING" : "MEETING_ENDED");
      if (meeting.status !== "active")
        throw new Error("Invalid meeting status");
      router.push(destination);
      // Keep the lock until navigation unmounts the form (or the user cancels).
      return;
    } catch (failure) {
      if (controller.signal.aborted) return;
      const status = failure instanceof ApiError ? failure.status : undefined;
      if (status === 401) {
        setError(
          "Your session has expired. Sign in again to join this meeting.",
        );
        setSignIn(`/auth?next=${encodeURIComponent(destination)}`);
      } else {
        setError(
          status === 404
            ? "Meeting not found. Check the invitation and try again."
            : status === 410
              ? failure instanceof ApiError && failure.code === "MEETING_ENDING"
                ? "This meeting is ending and cannot be joined."
                : "This meeting has ended. You can no longer join using this meeting link."
              : status === 400
                ? "Enter a valid meeting link or ID copied from an invitation."
                : status === 0 || (status !== undefined && status >= 500)
                  ? "Cannot reach the meeting service. Please try again shortly."
                  : "Unable to check this meeting. Please try again.",
        );
      }
      request.current = null;
      setBusy(false);
    }
  }

  return (
    <div className=" w-full min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => (open ? close() : setOpen(true))}
        className="w-full rounded-xl border border-[var(--color-dashboard-teal-secondary)]/70 bg-[var(--color-dashboard-teal-secondary)]/30 px-7 py-3 font-semibold text-[var(--color-dashboard-text-primary)] transition hover:border-[var(--color-primary-500)] hover:bg-[var(--color-dashboard-teal-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-500)]/30 cursor-pointer"
      >
        Join meeting
      </button>
      {open && (
        <section
          id={`${id}-panel`}
          aria-labelledby={`${id}-title`}
          // className="absolute top-1/4 left-[30%] mt-3 min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-4"
          className={`${
            open ? " scale-[1] opacity-100 " : " scale-[0] opacity-0 "
          } fixed left-0 top-0 z-20 flex h-screen w-full items-center justify-center bg-[var(--color-dashboard-overlay)]/80 transition-all duration-300`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
        >
          <div className="w-[90%] max-w-lg rounded-2xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-6 text-[var(--color-dashboard-text-primary)] shadow-2xl">
            <h2 id={`${id}-title`} className="text-xl font-semibold">
              Join a meeting
            </h2>
            <form
              onSubmit={submit}
              noValidate
              className="mt-3 space-y-3"
              aria-busy={busy}
            >
              <label
                htmlFor={`${id}-input`}
                className="block text-sm font-medium text-[var(--color-dashboard-text-primary)]"
              >
                Meeting link or ID
              </label>
              <input
                ref={input}
                id={`${id}-input`}
                type="text"
                value={value}
                readOnly={busy}
                onChange={(event) => {
                  setValue(event.target.value);
                  setError("");
                  setSignIn("");
                }}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Paste a meeting link or enter a meeting ID"
                aria-invalid={Boolean(error)}
                aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
                className="mt-2 block h-12 w-full min-w-0 rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-input)] px-4 text-[var(--color-dashboard-text-primary)] outline-none placeholder:text-[var(--color-dashboard-text-secondary)] focus:border-[var(--color-primary-500)] focus:ring-2 focus:ring-[var(--color-primary-500)]/25"
              />
              <p
                id={`${id}-help`}
                className="text-sm text-[var(--color-dashboard-text-secondary)]"
              >
                Paste the full invite link, its /meeting/ path, or the meeting
                ID from the link.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  disabled={busy || Boolean(signIn)}
                  className="rounded-xl bg-[var(--color-primary-500)] px-5 py-3 font-semibold text-white transition hover:bg-[var(--color-dashboard-teal-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? "Checking meeting…" : "Join meeting"}
                </button>
                <button
                  type="button"
                  onClick={close}
                  className="rounded-xl border border-[var(--color-dashboard-border)] px-5 py-3 text-[var(--color-dashboard-text-soft)] transition hover:border-[var(--color-primary-500)] hover:text-[var(--color-dashboard-text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <p role="status" className="text-sm">
                {busy ? "Checking meeting…" : ""}
              </p>
              {error && (
                <p id={`${id}-error`} role="alert" className="text-amber-200">
                  {error}
                </p>
              )}
              {/* Full navigation rechecks the expired session before the auth page renders. */}
              {signIn && (
                <a href={signIn} className="inline-block underline">
                  Sign in to join this meeting
                </a>
              )}
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
