"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/src/@libs/api/client";
import { useAuth } from "@/src/@modules/auth/context/AuthProvider";
import Link from "next/link";
import Pagination, { LoadState } from "../shared/Pagination";
import {
  attendanceLabel,
  pagePath,
  withFilters,
  type AttendanceSummary,
  type PageMetadata,
} from "../shared/pagination";
import { useDashboardData } from "../shared/useDashboardData";
import { BaseLoader } from "@/src/@base/components/BaseLoader";
import MeetingDetailsModal from "./MeetingDetailsModal";
import CreateMeetingForm from "../../meeting/components/CreateMeetingForm";
import JoinMeetingForm from "../../meeting/components/JoinMeetingForm";
import JoinMeetingFormCopy from "../../meeting/components/updated/JoinMeetingFormCopy";
import ProfileSection from "./ProfileSection";
import { useRouter } from "next/navigation";

type Section =
  | "overview"
  | "meetings"
  | "participants"
  | "profile"
  | "recordings";
type Row = Record<string, unknown> & { attendance?: AttendanceSummary };
type DashboardData = PageMetadata & {
  counts?: Record<string, number | null>;
  recentMeetings?: Row[];
  meetings?: Row[];
  items?: Row[];
  recordings?: Row[];
};
export default function UserSection({ section }: { section: Section }) {
  // Section navigation starts a fresh paging state even when React reuses the page.
  return <SectionContent key={section} section={section} />;
}
function SectionContent({ section }: { section: Section }) {
    const router = useRouter();
  
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [selectedMeeting, setSelectedMeeting] = useState<string | null>(null);
  const [query, setQuery] = useState({
    page: 1,
    filters:
      section === "meetings"
        ? ({ type: "hosted" } as Record<string, string>)
        : {},
  });
  const paginated =
    section === "meetings" ||
    section === "participants" ||
    section === "recordings";
  const path =
    section === "profile"
      ? null
      : section === "overview"
        ? "/dashboard/overview"
        : pagePath(
            section === "recordings" ? "/recordings" : `/dashboard/${section}`,
            query,
          );
  const { data, error, loading, reload } = useDashboardData<DashboardData>(
    path,
    api,
  );
  const rows =
    section === "meetings"
      ? (data?.meetings ?? [])
      : section === "participants"
        ? (data?.items ?? [])
        : (data?.recordings ?? []);
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setPasswordBusy(true);
    try {
      await api("/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Password updated successfully.");
      logout().then(() => router.replace("/auth"));
    } catch (failure) {
      setPasswordError(
        failure instanceof Error
          ? failure.message
          : "Unable to update password.",
      );
    } finally {
      setPasswordBusy(false);
    }
  }
  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-xl md:text-3xl font-bold">
        {section[0].toUpperCase() + section.slice(1)}
      </h1>
      {section === "recordings" && (
        <Link
          className="my-4 inline-block rounded border border-[var(--color-dashboard-border)] px-3 py-2 hover:cursor-not-allowed"
          href="/dashboard/recordings"
        >
          Manage playback, downloads and deletion
        </Link>
      )}
      {section === "meetings" && (
        <select
          aria-label="Meeting history type"
          value={query.filters.type}
          onChange={(e) =>
            setQuery((q) => withFilters(q, { type: e.target.value }))
          }
          className="rounded border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-2"
        >
          <option value="hosted">Hosted meetings</option>
          <option value="attended">Attended meetings</option>
        </select>
      )}
      <LoadState
        loading={loading}
        error={error}
        empty={paginated && !!data && rows.length === 0}
        reload={reload}
      />
      {section === "profile" && user && (
        <>
          {/* <dl className="max-w-xl divide-y divide-[var(--color-dashboard-divider)] rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] px-4">
            {[
              ["Name", user.displayName],
              ["Email", user.email],
              // ["Account ID", user.id],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-4">
                <dt className="text-[var(--color-dashboard-text-secondary)]">
                  {label}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {user.hasLocalPassword && (
            <form
              onSubmit={(event) => void changePassword(event)}
              className="mt-8 max-w-xl rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-5"
            >
              <h2 className="text-xl font-semibold">Change Password</h2>
              <p className="mt-1 text-sm text-[var(--color-dashboard-text-secondary)]">
                Use at least 8 characters for your new password.
              </p>
              {passwordError && (
                <p role="alert" className="mt-4 text-red-300">
                  {passwordError}
                </p>
              )}
              {passwordMessage && (
                <p role="status" className="mt-4 text-emerald-300">
                  {passwordMessage}
                </p>
              )}
              <label className="mt-4 block text-sm">
                Current Password
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="mt-1 w-full rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-background)] p-3"
                />
              </label>
              <label className="mt-4 block text-sm">
                New Password
                <input
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="mt-1 w-full rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-background)] p-3"
                />
              </label>
              <label className="mt-4 block text-sm">
                Confirm New Password
                <input
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="mt-1 w-full rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-background)] p-3"
                />
              </label>
              <button
                disabled={passwordBusy}
                aria-busy={passwordBusy}
                className="mt-5 inline-flex items-center gap-2 rounded bg-indigo-600 px-4 py-2 font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {passwordBusy && (
                  <BaseLoader color="#fff" size={18} label="Updating" />
                )}
                {passwordBusy ? "Updating…" : "Update password"}
              </button>
            </form>
          )} */}
          <ProfileSection
            user={user}
            currentPassword={currentPassword}
            setCurrentPassword={setCurrentPassword}
            newPassword={newPassword}
            setNewPassword={setNewPassword}
            confirmPassword={confirmPassword}
            setConfirmPassword={setConfirmPassword}
            passwordBusy={passwordBusy}
            passwordMessage={passwordMessage}
            passwordError={passwordError}
            changePassword={changePassword}
          />
        </>
      )}

      {data && section === "overview" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(data.counts ?? {}).map(([name, value]) => (
              <article
                key={name}
                className="rounded-xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-4"
              >
                <p className="text-sm capitalize text-(--color-dashboard-text-secondary)">
                  {name === "participants"
                    ? "Observed participants"
                    : name.replace(/[A-Z]/g, " $&")}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {value == null ? "0" : String(value)}
                </p>
              </article>
            ))}
          </div>
          <p className="mt-3 text-sm text-(--color-dashboard-text-secondary)">
            Attendance history reflects recorded connections. Historical
            coverage is unknown.
          </p>
          <section
            className="relative my-8 overflow-hidden rounded-2xl border border-(--color-dashboard-teal-secondary)/70 bg-(--color-dashboard-form) p-6 shadow-[inset_0_3px_0_var(--color-primary-500)] sm:p-8"
            aria-label="Create or join a meeting"
          >
            <div className="max-w-3xl">
              <h2 className="mb-1 text-lg font-semibold text-(--color-dashboard-text-primary)">
                Start a meeting
              </h2>
              <p className="mb-4 text-sm text-(--color-dashboard-text-secondary)">
                Create a new room or join an existing invitation.
              </p>
              <div className="flex flex-wrap items-end">
                <CreateMeetingForm />
                {/* <JoinMeetingForm /> */}
              </div>
            </div>
          </section>
          <h2 className="mt-8 text-xl font-semibold">Recent meetings</h2>
          <Rows
            rows={data.recentMeetings ?? []}
            columns={[
              ["title", "Meeting"],
              ["status", "Status"],
              ["createdAt", "Created"],
            ]}
          />
        </>
      )}

      {paginated && data && rows.length > 0 && (
        <Rows
          rows={rows}
          onDetails={
            section === "meetings"
              ? (row) => setSelectedMeeting(String(row.roomId))
              : undefined
          }
          columns={
            section === "meetings"
              ? [
                  ["title", "Meeting"],
                  ["hostName", "Host"],
                  ["status", "Status"],
                  ["attendance", "Attendance"],
                ]
              : section === "participants"
                ? [
                    ["meetingTitle", "Meeting"],
                    ["displayName", "Participant"],
                    ["participantType", "Type"],
                    ["joinedAt", "Joined"],
                    ["durationSeconds", "Duration (sec)"],
                    ["incomplete", "Incomplete"],
                  ]
                : [
                    ["title", "Recording"],
                    ["status", "Status"],
                    ["startedAt", "Started"],
                    ["durationSeconds", "Duration (sec)"],
                  ]
          }
        />
      )}
      {paginated && (
        <Pagination
          page={query.page}
          metadata={data}
          loading={loading}
          onPage={(page) => setQuery((q) => ({ ...q, page }))}
        />
      )}
      {selectedMeeting && (
        <MeetingDetailsModal
          key={selectedMeeting}
          roomId={selectedMeeting}
          onClose={() => setSelectedMeeting(null)}
        />
      )}
    </section>
  );
}
function Rows({
  rows,
  columns,
  onDetails,
}: {
  rows: Row[];
  columns: [string, string][];
  onDetails?: (row: Row) => void;
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--color-dashboard-border)]">
      <table className="w-full text-left text-sm">
        <thead className="bg-[var(--color-dashboard-card)] text-[var(--color-dashboard-text-secondary)]">
          <tr>
            {columns.map(([, label]) => (
              <th key={label} className="px-4 py-3 font-medium">
                {label}
              </th>
            ))}
            {onDetails && <th className="px-4 py-3 font-medium">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={String(row.id ?? row.roomId ?? index)}
              className="border-t border-[var(--color-dashboard-border)]"
            >
              {columns.map(([key]) => (
                <td key={key} className="px-4 py-3">
                  {key === "attendance"
                    ? attendanceLabel(row.attendance)
                    : row[key] == null
                      ? "—"
                      : [
                            "createdAt",
                            "startedAt",
                            "joinedAt",
                            "leftAt",
                          ].includes(key) && typeof row[key] === "string"
                        ? new Date(row[key]).toLocaleString()
                        : String(row[key])}
                </td>
              ))}
              {onDetails && (
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onDetails(row)}
                    className="rounded-lg border border-[var(--color-dashboard-teal-secondary)] px-3 py-1.5 text-[var(--color-dashboard-success)] transition hover:bg-[var(--color-dashboard-teal-secondary)]/20 cursor-pointer"
                  >
                    View details
                  </button>
                </td>
              )}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + (onDetails ? 1 : 0)}
                className="px-4 py-5 text-[var(--color-dashboard-text-secondary)]"
              >
                No records yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
