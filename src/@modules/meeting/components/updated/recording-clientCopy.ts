import { API_BASE_URL, ApiError } from "@/src/@libs/api/client";
import { savedJoinRequestCopy } from "./meeting-approval-clientCopy";

export type RecordingCopy = {
  id: string;
  roomId: string;
  title: string;
  status:
    | "starting"
    | "recording"
    | "processing"
    | "completed"
    | "failed";
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  deadlineAt: string | null;
  durationSeconds: number | null;
  sizeBytes: number | null;
  failure?: string | null;
};
export type RecordingStateCopy = {
  enabled: boolean;
  recording: RecordingCopy | null;
};
export async function recordingRequestCopy<T>(
  roomId: string,
  suffix = "",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = {};
  const admission = savedJoinRequestCopy(roomId);
  if (admission?.participantType === "guest" && admission.secret) {
    headers["x-meeting-request"] = admission.id;
    headers["x-join-secret"] = admission.secret;
  }
  const timeout = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
    : AbortSignal.timeout(15000);
  if (body !== undefined) {
    const csrf = await fetch(`${API_BASE_URL}/auth/csrf`, {
      credentials: "include",
      cache: "no-store",
      signal: timeout,
    });
    const data = await csrf.json().catch(() => ({}));
    if (!csrf.ok || typeof data.csrfToken !== "string")
      throw new Error("Unable to verify recording request. Please retry.");
    headers["x-csrf-token"] = data.csrfToken;
    headers["content-type"] = "application/json";
  }
  const response = await fetch(
    `${API_BASE_URL}/meetings/${encodeURIComponent(roomId)}/recordings${suffix}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers,
      credentials: "include",
      cache: "no-store",
      signal: timeout,
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      response.status,
      data.error || "Recording is unavailable. Please retry.",
      data.code,
    );
  return data as T;
}
