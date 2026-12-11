"use client";
import { useState } from "react";
import { adminApi } from "./api";
import Pagination, { LoadState } from "../shared/Pagination";
import { type PageMetadata } from "../shared/pagination";
import { useDashboardData } from "../shared/useDashboardData";

type Recording = { id: string; roomId: string; title: string; status: string; sizeBytes: number | null };
export default function AdminRecordingsPage() {
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const { data, loading, error: loadError, reload } = useDashboardData<PageMetadata & { items: Recording[] }>(`/recordings?page=${page}`, adminApi);
  async function remove(r: Recording) {
    if (!window.confirm(`Permanently delete “${r.title}” from private storage?`)) return;
    setError("");
    try { await adminApi(`/recordings/${r.id}/delete`, { method: "POST", body: "{}" }); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Deletion failed"); }
  }
  return <section><h1 className="text-3xl font-bold">Recordings</h1><p className="mt-2 text-[var(--color-dashboard-text-secondary)]">Stored videos stay private; deletion is audited.</p>
    {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    <LoadState loading={loading} error={loadError} empty={!data?.items.length} reload={reload}/>
    <div className="mt-6 space-y-3">{data?.items.map(r => <article key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--color-dashboard-border)] p-4"><div><p className="font-semibold">{r.title}</p><p className="text-sm text-[var(--color-dashboard-text-secondary)]">{r.roomId} · {r.status} · {r.sizeBytes == null ? "Size unavailable" : `${(r.sizeBytes / 1024 / 1024).toFixed(1)} MB`}</p></div><button disabled={r.status === "recording" || r.status === "processing" || r.status === "starting"} onClick={() => void remove(r)} className="rounded border border-red-800 px-3 py-2 text-red-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40">Delete</button></article>)}</div>
    <Pagination page={page} metadata={data} loading={loading} onPage={setPage}/>
  </section>;
}
