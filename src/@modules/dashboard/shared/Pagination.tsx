import { BaseLoader } from "@/src/@base/components/BaseLoader";
import { pageLabel, type PageMetadata } from "./pagination";
export default function Pagination({
  page,
  metadata,
  loading,
  onPage,
}: {
  page: number;
  metadata?: PageMetadata;
  loading: boolean;
  onPage: (page: number) => void;
}) {
  if (!loading && metadata && page <= 1 && !metadata.hasMore) return null;
  return (
    <nav
      aria-label="Pagination"
      className="mt-6 flex flex-wrap items-center gap-4"
    >
      <button
        disabled={loading || page <= 1}
        onClick={() => onPage(page - 1)}
        className="rounded border border-[var(--color-dashboard-border)] px-3 py-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
      >
        Previous
      </button>
      <span
        aria-live="polite"
        className="text-sm text-[var(--color-dashboard-text-secondary)]"
      >
        {pageLabel(page, metadata)}
      </span>
      <button
        disabled={loading || !metadata?.hasMore}
        onClick={() => onPage(page + 1)}
        className="rounded border border-[var(--color-dashboard-border)] px-3 py-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
      >
        Next
      </button>
    </nav>
  );
}
export function LoadState({
  loading,
  error,
  empty,
  reload,
}: {
  loading: boolean;
  error?: string;
  empty: boolean;
  reload: () => void;
}) {
  if (loading)
    return (
      <div className="mt-2 pl-2">
        {/* <p
        role="status"
        className="mt-4 inline-flex items-center gap-2 text-[var(--color-dashboard-text-secondary)]"
      >
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-300"
        />
        Loading…
      </p> */}
        <span className=" inline-flex items-center gap-2 text-(--color-dashboard-text-secondary)">
          <BaseLoader
            color="var(--color-primary-500)"
            size={20}
            // label={label}
          />

          <span>Loading……</span>
        </span>
      </div>
    );
  if (error)
    return (
      <div role="alert" className="mt-4 text-red-300">
        {error}{" "}
        <button className="underline cursor-pointer" onClick={reload}>
          Retry
        </button>
      </div>
    );
  if (empty)
    return (
      <p className="mt-4 text-[var(--color-dashboard-text-secondary)]">
        No records found.
      </p>
    );
  return null;
}
