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

test("guest can leave, reopen the link, and preserve the guest admission through login", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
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
    await guest.goto(inviteUrl);
    await expect(guest.getByRole("heading", { name: "Ready to join?" })).toBeVisible();
    await expect(guest.getByText("Browser guest (you)", { exact: true })).toBeVisible();

    // Simulate the case where sessionStorage proof is unavailable while the
    // authenticated browser session still has the server-issued admission map.
    await guest.evaluate(id => {
      sessionStorage.removeItem(`meeting-join:${id}`);
      sessionStorage.setItem(`meeting-auth-intent:${id}`, "1");
    }, roomId);
    await guest.goto(`/auth?next=${encodeURIComponent(`/meeting/${roomId}`)}`);
    await guest.getByRole("button", { name: "Create an account", exact: true }).click();
    await guest.getByLabel("Display name").fill("Guest account");
    await guest.getByLabel("Email", { exact: true }).fill(`rejoin-user-${Date.now()}@example.test`);
    await guest.getByLabel("Password", { exact: true }).fill("local test password 123");
    await guest.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(guest).toHaveURL(inviteUrl);
    await expect(guest.getByRole("heading", { name: "Ready to join?" })).toBeVisible();
    await expect(guest.getByText("Browser guest (you)", { exact: true })).toBeVisible();
    expect(await guest.evaluate(id => sessionStorage.getItem(`meeting-auth-intent:${id}`), roomId)).toBeNull();
    expect(notFoundResponses).toEqual([]);
  } finally {
    await guestContext.close();
    await hostContext.close();
  }
});
