"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/src/@libs/api/client";
import type { Meeting } from "../types";
export default function CreateMeetingForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const title = String(new FormData(event.currentTarget).get("title") || "");
    try {
      const result = await api<{ meeting: Meeting }>("/meetings", {
        method: "POST",
        body: { title },
      });
      router.push(`/meeting/${result.meeting.roomId}`);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to create meeting.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="w-full max-w-2xl space-y-3">
      <label className="block text-sm font-medium text-[var(--color-dashboard-text-primary)]">
        Meeting title (optional)
        <input
          disabled={busy}
          name="title"
          maxLength={120}
          className="mt-2 h-14 w-full rounded-xl border border-[var(--color-dashboard-teal-secondary)]/80 bg-[var(--color-dashboard-input)] px-4 text-[var(--color-dashboard-text-primary)] outline-none placeholder:text-[var(--color-dashboard-text-secondary)] focus:border-[var(--color-dashboard-teal-primary)] focus:ring-2 focus:ring-[var(--color-dashboard-teal-primary)]/25"
          placeholder="Thesis demonstration"
        />
      </label>
      <button
        disabled={busy}
        className="rounded-xl bg-[var(--color-dashboard-teal-primary)] px-5 py-3 font-semibold text-white transition hover:bg-[var(--color-dashboard-teal-hover)] disabled:opacity-50 cursor-pointer"
      >
        {busy ? "Creating…" : "Create meeting"}
      </button>
      <p role="alert" className="text-sm text-amber-200">
        {error}
      </p>
    </form>
  );
}
