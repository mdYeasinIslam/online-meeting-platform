"use client";
import { useEffect, useState } from "react";
import { requestDashboard } from "./pagination";

type Loader = <T>(path: string, options: { signal: AbortSignal }) => Promise<T>;
export function useDashboardData<T>(path: string | null, load: Loader) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    path: string;
    data?: T;
    error?: string;
  }>();
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!path) return;
    return requestDashboard(
      (signal) => load<T>(path, { signal }),
      (value) => {
        setResult({ path, ...value });
        setRefreshing(false);
      },
    );
  }, [path, load, revision]);
  const current = result?.path === path ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: path !== null && !current,
    refreshing,
    reload: () => { setRefreshing(true); setRevision((value) => value + 1); },
    setData: (update: T | ((previous: T | undefined) => T | undefined)) =>
      setResult((previous) => {
        const next = typeof update === "function"
          ? (update as (value: T | undefined) => T | undefined)(previous?.data)
          : update;
        return { path: path ?? "", data: next };
      }),
    mutate: (update: T | ((previous: T | undefined) => T | undefined)) =>
      setResult((previous) => {
        const next = typeof update === "function"
          ? (update as (value: T | undefined) => T | undefined)(previous?.data)
          : update;
        return { path: path ?? "", data: next };
      }),
  };
}
