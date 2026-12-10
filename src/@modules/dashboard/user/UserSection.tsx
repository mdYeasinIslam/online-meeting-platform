"use client";
import { useState } from "react";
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
  const { user } = useAuth();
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
  return (
    <section className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold">
        {section[0].toUpperCase() + section.slice(1)}
      </h1>
      {section === "recordings" && (
        <Link
          className="mb-4 inline-block rounded border border-slate-700 px-3 py-2"
          href="/dashboard#recordings"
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
          className="rounded border border-slate-700 bg-slate-900 p-2"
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
        <dl className="max-w-xl divide-y divide-slate-700 rounded-xl border border-slate-700 bg-slate-900 px-4">
          {[
            ["Name", user.displayName],
            ["Email", user.email],
            ["Account ID", user.id],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-4">
              <dt className="text-slate-400">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {data && section === "overview" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(data.counts ?? {}).map(([name, value]) => (
              <article
                key={name}
                className="rounded-xl border border-slate-700 bg-slate-900 p-4"
              >
                <p className="text-sm capitalize text-slate-400">
                  {name === "participants"
                    ? "Observed participants"
                    : name.replace(/[A-Z]/g, " $&")}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {value == null ? "Unavailable" : String(value)}
                </p>
              </article>
            ))}
          </div>
          <p className="mt-3 text-sm text-slate-400">
            Attendance history reflects recorded connections. Historical
            coverage is unknown.
          </p>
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
    </section>
  );
}
function Rows({ rows, columns }: { rows: Row[]; columns: [string, string][] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-700">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-900 text-slate-400">
          <tr>
            {columns.map(([, label]) => (
              <th key={label} className="px-4 py-3 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={String(row.id ?? row.roomId ?? index)}
              className="border-t border-slate-800"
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
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-5 text-slate-400">
                No records yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
