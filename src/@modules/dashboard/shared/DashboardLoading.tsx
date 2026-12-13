"use client";

import { BaseLoader } from "@/src/@base/components/BaseLoader";

export function DashboardLoadingOverlay({
  label = "Loading dashboard",
}: {
  label?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-black/50"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="relative left-20 rounded-2xl border border-(--color-dashboard-border)  p-6 shadow-2xl ">
        <BaseLoader color="var(--color-primary-500)" size={42} label={label} />
      </div>
    </div>
  );
}

export function InlineLoading({ label = "Loading" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-(--color-dashboard-text-secondary)">
      <BaseLoader color="var(--color-primary-500)" size={20} label={label} />

      <span>{label}…</span>
    </span>
  );
}
