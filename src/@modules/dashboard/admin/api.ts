import { API_BASE_URL } from "@/src/@libs/api/client";
export async function adminApi<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (method !== "GET" && method !== "HEAD") {
    const token = await fetch(`${API_BASE_URL}/admin/auth/csrf`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((x) => x.csrfToken as string);
    headers.set("X-CSRF-Token", token);
    if (init.body !== undefined && !(init.body instanceof FormData))
      headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_BASE_URL}/admin${path}`, {
    ...init,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${response.status})`);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
