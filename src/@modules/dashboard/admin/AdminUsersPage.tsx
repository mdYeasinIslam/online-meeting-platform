"use client";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { adminApi } from "./api";
import Pagination, { LoadState } from "../shared/Pagination";
import { pagePath, withFilters, type PageMetadata } from "../shared/pagination";
import { useDashboardData } from "../shared/useDashboardData";
import { ConfirmModal, DetailsModal, ModalLoading } from "./AdminModals";

type UserRow = {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "user";
  status: "active" | "disabled";
  createdAt: string;
};
type UserDetails = {
  user: UserRow;
  hostedMeetings: Array<{
    roomId: string;
    title: string;
    status: string;
    createdAt: string;
  }>;
  attendedMeetings: Array<{
    meetingId: string;
    joinedAt: string;
    durationSeconds: number | null;
  }>;
};
type PageData = PageMetadata & { items: UserRow[] };
export default function AdminUsersPage() {
  const [query, setQuery] = useState({
    page: 1,
    filters: {} as Record<string, string>,
  });
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [details, setDetails] = useState<UserDetails | null>(null);
  const [confirm, setConfirm] = useState<"delete" | null>(null);
  const {
    data,
    loading,
    error: loadError,
    reload,
    mutate,
  } = useDashboardData<PageData>(pagePath("/users", query), adminApi);
  useEffect(() => {
    if (!selected) {
      setDetails(null);
      return;
    }
    setDetails(null);
    void adminApi<UserDetails>(`/users/${selected.id}`)
      .then(setDetails)
      .catch((error) =>
        toast.error(
          error instanceof Error
            ? error.message
            : "Unable to load user details.",
        ),
      );
  }, [selected]);
  const updateRow = (id: string, patch: Partial<UserRow>) =>
    mutate(
      (previous) =>
        previous && {
          ...previous,
          items: previous.items.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        },
    );
  async function change(id: string, field: "role" | "status", value: string) {
    setBusy(`${id}:${field}`);
    try {
      await adminApi(`/users/${id}/${field}`, {
        method: "POST",
        body: JSON.stringify({ [field]: value }),
      });
      updateRow(id, { [field]: value as never });
      if (details?.user.id === id)
        setDetails(
          (old) =>
            old && { ...old, user: { ...old.user, [field]: value } as UserRow },
        );
      toast.success("User updated.");
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed.");
    } finally {
      setBusy("");
    }
  }
  async function remove() {
    if (!deleteTarget) return;
    setBusy(deleteTarget.id);
    try {
      await adminApi(`/users/${deleteTarget.id}/delete`, {
        method: "POST",
        body: "{}",
      });
      mutate(
        (previous) =>
          previous && {
            ...previous,
            items: previous.items.filter((item) => item.id !== deleteTarget.id),
            total: Math.max(0, (previous.total ?? 1) - 1),
          },
      );
      toast.success("User deleted.");
      setConfirm(null);
      setDeleteTarget(null);
      setSelected(null);
      if (query.page > 1 && data?.items.length === 1)
        setQuery((old) => ({ ...old, page: old.page - 1 }));
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Deletion failed.");
    } finally {
      setBusy("");
    }
  }
  return (
    <section>
      <h1 className="text-3xl font-bold">Users</h1>
      <p className="mt-2 text-(--color-dashboard-text-secondary)">
        Admin access is limited to allowlisted accounts.
      </p>
      <form
        className="mt-4 flex flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery((old) => withFilters(old, { search: search.trim() }));
        }}
      >
        <input
          aria-label="Search users"
          placeholder="Name or email"
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="rounded border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-2"
        />
        <button className="cursor-pointer rounded border border-(--color-dashboard-border) px-3 py-2">
          Search
        </button>
        <select
          aria-label="Filter by role"
          value={query.filters.role ?? ""}
          onChange={(event) =>
            setQuery((old) => withFilters(old, { role: event.target.value }))
          }
          className="rounded border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-2"
        >
          <option value="">All roles</option>
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
        <select
          aria-label="Filter by status"
          value={query.filters.status ?? ""}
          onChange={(event) =>
            setQuery((old) => withFilters(old, { status: event.target.value }))
          }
          className="rounded border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-2"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </form>
      <LoadState
        loading={loading}
        error={loadError}
        empty={!data?.items.length}
        reload={reload}
      />
      <div className="mt-6 space-y-3">
        {data?.items.map((user) => (
          <article
            key={user.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-(--color-dashboard-border) p-4"
          >
            <div>
              <p className="font-semibold">{user.displayName}</p>
              <p className="text-sm text-(--color-dashboard-text-secondary)">
                {user.email} · {new Date(user.createdAt).toLocaleDateString()} ·{" "}
                {user.status}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelected(user)}
                className="cursor-pointer rounded border border-(--color-dashboard-border) px-3 py-2"
              >
                Details
              </button>
              <select
                aria-label={`Role for ${user.email}`}
                disabled={busy !== "" && !busy.startsWith(`${user.id}:`)}
                value={user.role}
                onChange={(event) =>
                  void change(user.id, "role", event.target.value)
                }
                className="rounded border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-2 disabled:opacity-50"
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
              <select
                aria-label={`Status for ${user.email}`}
                disabled={busy !== "" && !busy.startsWith(`${user.id}:`)}
                value={user.status}
                onChange={(event) =>
                  void change(user.id, "status", event.target.value)
                }
                className="rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-2 disabled:opacity-50"
              >
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
              <button
                type="button"
                disabled={busy !== "" && busy !== user.id}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleteTarget(user);
                  setConfirm("delete");
                }}
                className="cursor-pointer rounded border border-red-800 px-3 py-2 text-red-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      <Pagination
        page={query.page}
        metadata={data}
        loading={loading}
        onPage={(page) => setQuery((old) => ({ ...old, page }))}
      />
      <DetailsModal
        open={!!selected && !confirm}
        title={
          details?.user.displayName ?? selected?.displayName ?? "User details"
        }
        subtitle={details?.user.email ?? selected?.email}
        onClose={() => setSelected(null)}
      >
        {!details ? (
          <ModalLoading />
        ) : (
          <div className="space-y-5 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <p>
                <b>Role:</b> {details.user.role}
              </p>
              <p>
                <b>Statusasdfs:</b> {details.user.status}
              </p>
              <p>
                <b>Joined:</b>{" "}
                {new Date(details.user.createdAt).toLocaleString()}
              </p>
            </div>
            <div>
              <h3 className="font-semibold">Hosted meetings</h3>
              <ul className="mt-2 space-y-1 text-(--color-dashboard-text-secondary)">
                {details.hostedMeetings.map((meeting) => (
                  <li key={meeting.roomId}>
                    {meeting.title} · {meeting.status} ·{" "}
                    {new Date(meeting.createdAt).toLocaleDateString()}
                  </li>
                ))}
                {!details.hostedMeetings.length && <li>None</li>}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold">Attended meetings</h3>
              <ul className="mt-2 space-y-1 text-[var(--color-dashboard-text-secondary)]">
                {details.attendedMeetings.map((meeting, index) => (
                  <li key={`${meeting.meetingId}-${index}`}>
                    {meeting.meetingId} ·{" "}
                    {new Date(meeting.joinedAt).toLocaleString()}
                  </li>
                ))}
                {!details.attendedMeetings.length && <li>None</li>}
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!!busy}
                onClick={() =>
                  void change(
                    details.user.id,
                    "status",
                    details.user.status === "active" ? "disabled" : "active",
                  )
                }
                className="cursor-pointer rounded border border-[var(--color-dashboard-border)] px-3 py-2 disabled:opacity-50"
              >
                {details.user.status === "active" ? "Disable" : "Activate"}
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() =>
                  void change(
                    details.user.id,
                    "role",
                    details.user.role === "admin" ? "user" : "admin",
                  )
                }
                className="cursor-pointer rounded border border-[var(--color-dashboard-border)] px-3 py-2 disabled:opacity-50"
              >
                Make {details.user.role === "admin" ? "user" : "admin"}
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleteTarget(selected);
                  setConfirm("delete");
                }}
                className="cursor-pointer rounded border border-red-800 px-3 py-2 text-red-200 disabled:opacity-50"
              >
                Delete user
              </button>
            </div>
          </div>
        )}
      </DetailsModal>
      <ConfirmModal
        open={confirm === "delete"}
        title="Delete user?"
        message={
          <>
            This permanently deletes <b>{deleteTarget?.displayName}</b> and cannot
            be undone.
          </>
        }
        confirmLabel="Delete"
        danger
        busy={busy === deleteTarget?.id}
        onClose={() => {
          setConfirm(null);
          setDeleteTarget(null);
        }}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
