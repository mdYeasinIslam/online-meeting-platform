"use client";
import { useState } from "react";
import { adminApi } from "./api";
import Pagination, { LoadState } from "../shared/Pagination";
import { pagePath, withFilters, type PageMetadata } from "../shared/pagination";
import { useDashboardData } from "../shared/useDashboardData";

export default function AdminTablePage({ title, endpoint, columns }: { title: string; endpoint: string; columns: [string, string][] }) {
  const [query, setQuery] = useState({ page: 1, filters: {} as Record<string, string> });
  const [meetingId, setMeetingId] = useState("");
  const { data, loading, error, reload } = useDashboardData<PageMetadata & { items: Record<string, unknown>[] }>(pagePath(endpoint, query), adminApi);
  return <section><h1 className="text-3xl font-bold">{title}</h1>
    {endpoint === "/participants" && <form className="mt-4 flex gap-3" onSubmit={e => { e.preventDefault(); setQuery(q => withFilters(q, { meetingId: meetingId.trim() })); }}><input aria-label="Filter by meeting ID" placeholder="Meeting ID (exact)" value={meetingId} onChange={e => setMeetingId(e.target.value)} className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"/><button className="rounded border border-[var(--color-dashboard-border)] px-3 py-2 cursor-pointer">Apply filter</button></form>}
    <LoadState loading={loading} error={error} empty={!data?.items.length} reload={reload}/>
    {!!data?.items.length && <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--color-dashboard-border)]"><table className="w-full text-left text-sm"><thead className="bg-[var(--color-dashboard-card)] text-[var(--color-dashboard-text-secondary)]"><tr>{columns.map(([, name]) => <th key={name} className="px-4 py-3 font-medium">{name}</th>)}</tr></thead><tbody>{data.items.map((item, i) => <tr key={String(item._id ?? item.id ?? i)} className="border-t border-[var(--color-dashboard-border)]">{columns.map(([key]) => <td key={key} className="px-4 py-3">{item[key] == null ? "—" : item[key] instanceof Object ? JSON.stringify(item[key]) : String(item[key])}</td>)}</tr>)}</tbody></table></div>}
    <Pagination page={query.page} metadata={data} loading={loading} onPage={page => setQuery(q => ({ ...q, page }))}/>
  </section>;
}
