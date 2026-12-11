"use client";
import { useState } from "react";
import { adminApi } from "./api";
import Pagination, { LoadState } from "../shared/Pagination";
import { pagePath, withFilters, type PageMetadata } from "../shared/pagination";
import { useDashboardData } from "../shared/useDashboardData";

type UserRow = { id: string; email: string; displayName: string; role: "admin" | "user"; status: "active" | "disabled"; createdAt: string };
export default function AdminUsersPage() {
  const [query, setQuery] = useState({ page: 1, filters: {} as Record<string, string> });
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const { data, loading, error: loadError, reload } = useDashboardData<PageMetadata & { items: UserRow[] }>(pagePath("/users", query), adminApi);
  async function change(id: string, field: "role" | "status", value: string) {
    setError("");
    try { await adminApi(`/users/${id}/${field}`, { method: "POST", body: JSON.stringify({ [field]: value }) }); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Update failed"); }
  }
  return <section><h1 className="text-3xl font-bold">Users</h1><p className="mt-2 text-[var(--color-dashboard-text-secondary)]">Admin access is limited to allowlisted accounts.</p>
    <form className="mt-4 flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); setQuery(q => withFilters(q, { search: search.trim() })); }}>
      <input aria-label="Search users" placeholder="Name or email" maxLength={100} value={search} onChange={e => setSearch(e.target.value)} className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"/>
      <button className="rounded border border-[var(--color-dashboard-border)] px-3 py-2 cursor-pointer">Search</button>
      <select aria-label="Filter by role" value={query.filters.role ?? ""} onChange={e => setQuery(q => withFilters(q, { role: e.target.value }))} className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"><option value="">All roles</option><option value="user">User</option><option value="admin">Admin</option></select>
      <select aria-label="Filter by status" value={query.filters.status ?? ""} onChange={e => setQuery(q => withFilters(q, { status: e.target.value }))} className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"><option value="">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option></select>
    </form>
    {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    <LoadState loading={loading} error={loadError} empty={!data?.items.length} reload={reload}/>
    <div className="mt-6 space-y-3">{data?.items.map(u => <article key={u.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--color-dashboard-border)] p-4"><div><p className="font-semibold">{u.displayName}</p><p className="text-sm text-[var(--color-dashboard-text-secondary)]">{u.email} · {new Date(u.createdAt).toLocaleDateString()}</p></div><div className="flex gap-2"><select aria-label={`Role for ${u.email}`} value={u.role} onChange={e => void change(u.id, "role", e.target.value)} className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"><option value="user">User</option><option value="admin">Admin</option></select><select aria-label={`Status for ${u.email}`} value={u.status} onChange={e => void change(u.id, "status", e.target.value)} className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2"><option value="active">Active</option><option value="disabled">Disabled</option></select></div></article>)}</div>
    <Pagination page={query.page} metadata={data} loading={loading} onPage={page => setQuery(q => ({ ...q, page }))}/>
  </section>;
}
