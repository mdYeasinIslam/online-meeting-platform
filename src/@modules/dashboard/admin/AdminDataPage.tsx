"use client";
import { useEffect, useState } from "react";
import { adminApi } from "./api";
import { InlineLoading } from "../shared/DashboardLoading";
export default function AdminDataPage({
  title,
  endpoint,
}: {
  title: string;
  endpoint: string;
}) {
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    adminApi(endpoint)
      .then((x) => {
        if (live) setData(x);
      })
      .catch((e) => {
        if (live)
          setError(e instanceof Error ? e.message : "Unable to load data");
      });
    return () => {
      live = false;
    };
  }, [endpoint]);
  return (
    <section>
      <h1 className="text-3xl font-bold">{title}</h1>
      {error ? (
        <p role="alert" className="mt-4 text-red-300">
          {error}
        </p>
      ) : data === null ? (
        <p role="status" className="mt-4">
          <InlineLoading />
        </p>
      ) : (
        <pre className="mt-6 overflow-auto rounded-xl border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-card)] p-4 text-sm">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </section>
  );
}
