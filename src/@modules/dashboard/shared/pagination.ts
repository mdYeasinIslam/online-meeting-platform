export type PageMetadata = { page: number; pageSize: number; total?: number; hasMore: boolean };
export type AttendanceSummary = { state: "available" | "unavailable" | "confirmed_zero"; coverage: "unknown" | "complete"; intervalCount: number | null };
export type PageQuery = { page: number; filters: Record<string, string> };
export function withFilters(query: PageQuery, filters: Record<string, string>): PageQuery {
  return { page: 1, filters: { ...query.filters, ...filters } };
}
export function pagePath(endpoint: string, query: PageQuery) {
  const params = new URLSearchParams({ page: String(query.page) });
  Object.entries(query.filters).forEach(([key, value]) => { if (value) params.set(key, value); });
  return `${endpoint}?${params}`;
}
export function pageLabel(page: number, metadata?: PageMetadata | null) {
  return metadata?.total == null ? `Page ${page}` : `Page ${page} of ${Math.max(1, Math.ceil(metadata.total / metadata.pageSize))} · ${metadata.total} records`;
}
export function attendanceLabel(summary?: AttendanceSummary) {
  if (!summary || summary.state === "unavailable") return "Unavailable";
  if (summary.state === "confirmed_zero") return "0 (confirmed)";
  return `${summary.intervalCount} observed intervals${summary.coverage === "unknown" ? " · coverage unknown" : ""}`;
}

// Defer dispatch until after effect cleanup, avoiding duplicate requests on
// React's development setup/cleanup cycle. Aborts and late settlements are ignored.
export function requestDashboard<T>(load: (signal: AbortSignal) => Promise<T>, settle: (result: { data: T; error?: never } | { data?: never; error: string }) => void) {
  const controller = new AbortController();
  void Promise.resolve().then(async () => {
    if (controller.signal.aborted) return;
    try {
      const data = await load(controller.signal);
      if (!controller.signal.aborted) settle({ data });
    } catch (error) {
      if (!controller.signal.aborted) settle({ error: error instanceof Error ? error.message : "Unable to load records" });
    }
  });
  return () => controller.abort();
}
