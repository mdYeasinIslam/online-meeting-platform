import { API_BASE_URL, ApiError } from "@/src/@libs/api/client";
import { savedJoinRequestCopy } from "@/src/@modules/meeting/components/updated/meeting-approval-clientCopy";
import { retryConversationCsrfCopy, type ConversationEventCopy } from "./conversationCopy";

const CSRF_CACHE_MS = 10 * 60_000;
let csrfTokenCopy: string | null = null;
let csrfExpiresAtCopy = 0;
let csrfInFlightCopy: Promise<string> | null = null;
let csrfGenerationCopy = 0;

export function clearConversationCsrfCacheCopy() {
  csrfTokenCopy = null;
  csrfExpiresAtCopy = 0;
  csrfGenerationCopy += 1;
}

if (typeof window !== "undefined") {
  window.addEventListener("auth-expired", clearConversationCsrfCacheCopy);
}

async function csrfCopy(): Promise<string> {
  if (csrfTokenCopy && csrfExpiresAtCopy > Date.now()) return csrfTokenCopy;
  if (csrfInFlightCopy) return csrfInFlightCopy;
  const generation = csrfGenerationCopy;
  csrfInFlightCopy = fetch(`${API_BASE_URL}/auth/csrf`, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
    .then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.csrfToken !== "string")
        throw new Error("Unable to verify conversation request. Please retry.");
      const token = data.csrfToken as string;
      if (generation === csrfGenerationCopy) {
        csrfTokenCopy = token;
        csrfExpiresAtCopy = Date.now() + CSRF_CACHE_MS;
      }
      return token;
    })
    .finally(() => {
      csrfInFlightCopy = null;
    });
  return csrfInFlightCopy!;
}

export async function conversationRequestCopy<T>(roomId: string, query = "", body?: { id: string; kind: "message" | "sign"; text: string }, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  const admission = savedJoinRequestCopy(roomId);
  if (admission?.participantType === "guest" && admission.secret) {
    headers["x-meeting-request"] = admission.id; headers["x-join-secret"] = admission.secret;
  }
  const timeout = signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000);
  const url = `${API_BASE_URL}/meetings/${encodeURIComponent(roomId)}/conversation${query}`;
  const response = body
    ? await retryConversationCsrfCopy(
        csrfCopy,
        (token) => {
          headers["x-csrf-token"] = token;
          headers["content-type"] = "application/json";
          return fetch(url, { method: "POST", headers, credentials: "include", cache: "no-store", signal: timeout, body: JSON.stringify(body) });
        },
        clearConversationCsrfCacheCopy,
      )
    : await fetch(url, { method: "GET", headers, credentials: "include", cache: "no-store", signal: timeout });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error || "Conversation is unavailable. Please retry.", data.code);
  return data as T;
}
export type ConversationPageCopy = { events: ConversationEventCopy[]; hasMore: boolean };
