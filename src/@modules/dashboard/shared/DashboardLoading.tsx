"use client";

import { BaseLoader } from "@/src/@base/components/BaseLoader";

export function DashboardLoadingOverlay({ label = "Loading dashboard" }: { label?: string }) {
  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-black/50"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="rounded-2xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)]/95 p-6 shadow-2xl">
        <BaseLoader color="var(--color-primary-500)" size={42} label={label} />
      </div>
    </div>
  );
}

export function InlineLoading({ label = "Loading" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[var(--color-dashboard-text-secondary)]">
      <BaseLoader color="var(--color-primary-500)" size={20} label={label} />
      <span>{label}…</span>
    </span>
  );
}
