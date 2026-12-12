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
    <form onSubmit={submit} className="w-full max-w-full flex items-end  gap-2">
      <label className=" block text-sm font-medium text-(--color-dashboard-text-primary)">
        Meeting title (optional)
        <input
          disabled={busy}
          name="title"
          maxLength={120}
          className="mt-2 h-12 w-full rounded-xl border border-(--color-dashboard-teal-secondary)/80 bg-(--color-dashboard-input) px-4 text-[var(--color-dashboard-text-primary)] outline-none placeholder:text-[var(--color-dashboard-text-secondary)] focus:border-[var(--color-primary-500)] focus:ring-2 focus:ring-[var(--color-primary-500)]/25"
          placeholder="Thesis demonstration"
        />
      </label>
      <button
        disabled={busy}
        className="max-sm:w-full rounded-xl bg-(--color-primary-500) px-5 py-3 mb- font-semibold text-white transition hover:bg-(--color-primary-400) disabled:opacity-50 cursor-pointer"
      >
        {busy ? "Creating…" : "Create meeting"}
      </button>
      <p role="alert" className="text-sm text-amber-200">
        {error}
      </p>
    </form>
  );
}
