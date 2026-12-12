"use client";
import { useEffect, useState } from "react";
import { requestDashboard } from "./pagination";

type Loader = <T>(path: string, options: { signal: AbortSignal }) => Promise<T>;
export function useDashboardData<T>(path: string | null, load: Loader) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>();
  const key = JSON.stringify([path, revision]);
  useEffect(() => {
    if (!path) return;
    return requestDashboard(
      (signal) => load<T>(path, { signal }),
      (value) => setResult({ key, ...value }),
    );
  }, [path, load, key]);
  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: path !== null && !current,
    reload: () => setRevision((value) => value + 1),
  };
}
