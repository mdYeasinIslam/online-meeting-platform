import { pageLabel, type PageMetadata } from "./pagination";
export default function Pagination({ page, metadata, loading, onPage }: { page: number; metadata?: PageMetadata; loading: boolean; onPage: (page: number) => void }) {
  return <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center gap-4">
    <button disabled={loading || page <= 1} onClick={() => onPage(page - 1)} className="rounded border border-slate-700 px-3 py-2 disabled:opacity-40">Previous</button>
    <span aria-live="polite" className="text-sm text-slate-400">{pageLabel(page, metadata)}</span>
    <button disabled={loading || !metadata?.hasMore} onClick={() => onPage(page + 1)} className="rounded border border-slate-700 px-3 py-2 disabled:opacity-40">Next</button>
  </nav>;
}
export function LoadState({ loading, error, empty, reload }: { loading: boolean; error?: string; empty: boolean; reload: () => void }) {
  if (loading) return <p role="status" className="mt-4 inline-flex items-center gap-2 text-slate-400"><span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-300" />Loading…</p>;
  if (error) return <div role="alert" className="mt-4 text-red-300">{error} <button className="underline" onClick={reload}>Retry</button></div>;
  if (empty) return <p className="mt-4 text-slate-400">No records found.</p>;
  return null;
}
