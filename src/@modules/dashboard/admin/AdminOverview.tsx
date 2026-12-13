"use client";
import { useEffect, useState } from "react";
import { adminApi } from "./api";
import { InlineLoading } from "../shared/DashboardLoading";
type Overview = {
  metrics: Record<string, number | null>;
  recentUsers: {
    _id: string;
    email: string;
    displayName: string;
    role: string;
    status: string;
  }[];
  recentMeetings: { roomId: string; title: string; status: string }[];
};
export default function AdminOverview() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    adminApi<Overview>("/overview")
      .then(setData)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Unable to load overview"),
      );
  }, []);
  return (
    <section>
      <h1 className="text-3xl font-bold">Platform overview</h1>
      {error && (
        <p role="alert" className="mt-4 text-red-300">
          {error}
        </p>
      )}
      {!data && !error ? (
        <p role="status" className="mt-4">
          <InlineLoading />
        </p>
      ) : (
        data && (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Object.entries(data.metrics).map(([key, value]) => (
                <article
                  key={key}
                  className="rounded-xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-5"
                >
                  <p className="text-sm capitalize text-(--color-dashboard-text-secondary)">
                    {key.replace(/[A-Z]/g, " $&")}
                  </p>
                  <p className="mt-2 text-3xl font-semibold">
                    {value == null
                      ? "Unavailable"
                      : key === "storageBytes"
                        ? `${(value / 1024 / 1024).toFixed(1)} MB`
                        : value}
                  </p>
                </article>
              ))}
            </div>
            <div className="mt-8 grid gap-8 xl:grid-cols-2">
              <section>
                <h2 className="text-xl font-semibold">Recent users</h2>
                <List
                  rows={data.recentUsers.map((u) => ({
                    label: u.displayName,
                    detail: u.email,
                    tag: `${u.role} · ${u.status}`,
                  }))}
                />
              </section>
              <section>
                <h2 className="text-xl font-semibold">Recent meetings</h2>
                <List
                  rows={data.recentMeetings.map((m) => ({
                    label: m.title,
                    detail: m.roomId,
                    tag: m.status,
                  }))}
                />
              </section>
            </div>
          </>
        )
      )}
    </section>
  );
}
function List({
  rows,
}: {
  rows: { label: string; detail: string; tag: string }[];
}) {
  return (
    <ul className="mt-3 divide-y divide-[var(--color-dashboard-divider)] rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)]">
      {rows.map((r, i) => (
        <li key={`${r.detail}-${i}`} className="flex justify-between gap-3 p-4">
          <div>
            <p className="font-medium">{r.label}</p>
            <p className="text-sm text-[var(--color-dashboard-text-secondary)]">
              {r.detail}
            </p>
          </div>
          <span className="text-sm text-[var(--color-dashboard-text-primary)]">
            {r.tag}
          </span>
        </li>
      ))}
    </ul>
  );
}
