import { API_BASE_URL, ApiError } from "@/src/@libs/api/client";
import { savedJoinRequestCopy } from "@/src/@modules/meeting/components/updated/meeting-approval-clientCopy";
import type { ConversationEventCopy } from "./conversationCopy";
export async function conversationRequestCopy<T>(roomId: string, query = "", body?: { id: string; kind: "message" | "sign"; text: string }, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  const admission = savedJoinRequestCopy(roomId);
  if (admission?.participantType === "guest" && admission.secret) {
    headers["x-meeting-request"] = admission.id; headers["x-join-secret"] = admission.secret;
  }
  const timeout = signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000);
  if (body) {
    const csrf = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: "include", cache: "no-store", signal: timeout });
    const data = await csrf.json().catch(() => ({}));
    if (!csrf.ok || typeof data.csrfToken !== "string") throw new Error("Unable to verify conversation request. Please retry.");
    headers["x-csrf-token"] = data.csrfToken; headers["content-type"] = "application/json";
  }
  const response = await fetch(`${API_BASE_URL}/meetings/${encodeURIComponent(roomId)}/conversation${query}`, { method: body ? "POST" : "GET", headers, credentials: "include", cache: "no-store", signal: timeout, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error || "Conversation is unavailable. Please retry.", data.code);
  return data as T;
}
export type ConversationPageCopy = { events: ConversationEventCopy[]; hasMore: boolean };
