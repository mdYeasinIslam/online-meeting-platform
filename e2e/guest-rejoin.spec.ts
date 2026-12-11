import { expect, test, type Page } from "@playwright/test";

const apiBase = "http://localhost:5000/api";

async function api(page: Page, method: "GET" | "POST", path: string, body?: unknown) {
  return page.evaluate(async ({ apiBase, method, path, body }) => {
    const headers: Record<string, string> = {};
    if (method === "POST") {
      const csrfResponse = await fetch(`${apiBase}/auth/csrf`, { credentials: "include", cache: "no-store" });
      const csrf = await csrfResponse.json();
      headers["x-csrf-token"] = csrf.csrfToken;
      headers["content-type"] = "application/json";
    }
    const response = await fetch(`${apiBase}${path}`, {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  }, { apiBase, method, path, body });
}

test("guest can leave, close the tab, and rejoin without login or another approval", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  let guest = await guestContext.newPage();
  const notFoundResponses: string[] = [];
  guest.on("response", response => {
    if (response.status() === 404) notFoundResponses.push(`${response.request().method()} ${response.url()}`);
  });

  try {
    await host.goto("/");
    const hostRegistration = await api(host, "POST", "/auth/register", {
      email: `rejoin-host-${Date.now()}@example.test`,
      displayName: "Rejoin host",
      password: "local test password 123",
    });
    expect(hostRegistration.status).toBe(201);
    const created = await api(host, "POST", "/meetings", { title: "Guest rejoin browser test" });
    expect(created.status).toBe(201);
    const inviteUrl = created.body.inviteUrl as string;
    const roomId = created.body.meeting.roomId as string;

    await guest.goto(inviteUrl);
    await guest.getByRole("button", { name: "No, continue as guest" }).click();
    await guest.getByLabel("Display name").fill("Browser guest");
    await guest.getByRole("button", { name: "Request to join" }).click();
    await expect(guest.getByRole("heading", { name: "Waiting for the host" })).toBeVisible();

    const pending = await api(host, "GET", `/meetings/${roomId}/join-requests/pending`);
    expect(pending.status).toBe(200);
    const guestRequest = pending.body.requests.find((entry: { displayName: string }) => entry.displayName === "Browser guest");
    expect(guestRequest).toBeTruthy();
    const approved = await api(host, "POST", `/meetings/${roomId}/join-requests/${guestRequest.id}/accept`);
    expect(approved.status).toBe(200);
    await expect(guest.getByRole("heading", { name: "Ready to join?" })).toBeVisible();

    await guest.getByRole("button", { name: "Leave meeting" }).click();
    await expect(guest).not.toHaveURL(inviteUrl);
    await guest.close();
    guest = await guestContext.newPage();
    guest.on("response", response => {
      if (response.status() === 404) notFoundResponses.push(`${response.request().method()} ${response.url()}`);
    });
    await guest.goto(inviteUrl);
    await expect(guest.getByRole("heading", { name: "Ready to join?" })).toBeVisible();
    await expect(guest.getByText("Browser guest (you)", { exact: true })).toBeVisible();
    const noticeResult = await guest.evaluate(async ({ roomId, requestId }) => {
      const csrfResponse = await fetch("http://localhost:5000/api/auth/csrf", { credentials: "include" });
      const csrf = (await csrfResponse.json()) as { csrfToken: string };
      const proof = JSON.parse(localStorage.getItem(`meeting-join:${roomId}`) ?? "null") as { secret?: string } | null;
      const response = await fetch(`http://localhost:5000/api/meetings/${roomId}/join-requests/${requestId}/notice`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-csrf-token": csrf.csrfToken, ...(proof?.secret ? { "x-join-secret": proof.secret } : {}) },
        body: JSON.stringify({ recordingNoticeAcknowledged: true }),
      });
      return { status: response.status, body: await response.json().catch(() => ({})) };
    }, { roomId, requestId: guestRequest.id });
    expect(noticeResult.status).toBe(200);
    const pendingAfterReopen = await api(host, "GET", `/meetings/${roomId}/join-requests/pending`);
    expect(pendingAfterReopen.status).toBe(200);
    expect(pendingAfterReopen.body.requests).toHaveLength(0);
    expect(notFoundResponses).toEqual([]);
  } finally {
    await guestContext.close();
    await hostContext.close();
  }
});
