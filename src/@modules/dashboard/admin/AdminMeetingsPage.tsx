"use client";
import { useState } from "react";
import { adminApi } from "./api";
import Pagination, { LoadState } from "../shared/Pagination";
import { attendanceLabel, pagePath, withFilters, type AttendanceSummary, type PageMetadata } from "../shared/pagination";
import { useDashboardData } from "../shared/useDashboardData";

type MeetingRow = { roomId: string; title: string; status: string; attendance?: AttendanceSummary; host?: { email?: string } | null };
export default function AdminMeetingsPage() {
  const [query, setQuery] = useState({ page: 1, filters: {} as Record<string, string> });
  const [error, setError] = useState("");
  const { data, loading, error: loadError, reload } = useDashboardData<PageMetadata & { items: MeetingRow[] }>(pagePath("/meetings", query), adminApi);
  async function terminate(id: string) {
    if (!window.confirm("End this meeting for every participant?")) return;
    setError("");
    try { await adminApi(`/meetings/${encodeURIComponent(id)}/terminate`, { method: "POST", body: "{}" }); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Termination failed"); }
  }
  return <section><h1 className="text-3xl font-bold">Meetings</h1>
    <select aria-label="Filter by meeting status" value={query.filters.status ?? ""} onChange={e => setQuery(q => withFilters(q, { status: e.target.value }))} className="mt-4 rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"><option value="">All statuses</option><option value="active">Active</option><option value="ending">Ending</option><option value="ended">Ended</option></select>
    {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    <LoadState loading={loading} error={loadError} empty={!data?.items.length} reload={reload}/>
    <div className="mt-6 space-y-3">{data?.items.map(m => <article key={m.roomId} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--color-dashboard-border)] p-4"><div><p className="font-semibold">{m.title}</p><p className="text-sm text-[var(--color-dashboard-text-secondary)]">{m.roomId} · {m.host?.email ?? "Unknown host"} · Attendance: {attendanceLabel(m.attendance)} · {m.status}</p></div>{m.status !== "ended" && <button onClick={() => void terminate(m.roomId)} className="rounded border border-red-800 px-3 py-2 text-red-200 cursor-pointer">Terminate</button>}</article>)}</div>
    <Pagination page={query.page} metadata={data} loading={loading} onPage={page => setQuery(q => ({ ...q, page }))}/>
  </section>;
}
