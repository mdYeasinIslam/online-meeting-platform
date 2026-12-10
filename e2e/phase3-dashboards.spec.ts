import { test, expect, type Page } from "@playwright/test";
const api = "http://localhost:5018/api";
const password = "phase3 disposable password";
async function login(page: Page, name: string, admin = false) {
  await page.goto(admin ? "/admin/login" : "/auth");
  await page.getByLabel("Email", { exact: true }).fill(`${name}@phase3.test`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(admin ? /\/admin$/ : /localhost:3000\/$/);
}
async function post(page: Page, path: string, body = {}, admin = false) {
  const csrf = await (await page.request.get(`${api}/${admin ? "admin/auth" : "auth"}/csrf`)).json();
  return page.request.post(`${api}${path}`, { headers: { Origin: "http://localhost:3000", "X-CSRF-Token": csrf.csrfToken }, data: body });
}

test("normal and Admin browser login/logout keep cookies and sessions isolated", async ({ page, context }) => {
  await login(page, "alice"); await page.goto("/dashboard"); await expect(page).toHaveURL(/\/dashboard$/);
  expect((await page.request.get(`${api}/admin/auth/me`)).status()).toBe(401);
  await page.goto("/admin/users"); await expect(page).toHaveURL(/\/admin\/login\?returnTo=/);
  await login(page, "admin", true); await expect(page.getByRole("link", { name: "Admin Console" })).toBeVisible();
  const cookies = await context.cookies();
  expect(cookies.find(c => c.name === "lets-talk.sid")?.path).toBe("/");
  expect(cookies.find(c => c.name === "lets-talk.admin.sid")?.path).toBe("/api/admin");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await page.request.get(`${api}/auth/me`)).status()).toBe(200);
  expect((await page.request.get(`${api}/admin/auth/me`)).status()).toBe(401);
  await login(page, "admin", true);
  expect((await post(page, "/auth/logout")).status()).toBe(204);
  expect((await page.request.get(`${api}/auth/me`)).status()).toBe(401);
  expect((await page.request.get(`${api}/admin/auth/me`)).status()).toBe(200);
  await page.reload(); await expect(page.getByRole("link", { name: "Admin Console" })).toBeVisible();
});

for (const kind of ["revoked", "disabled", "delisted"]) test(`Admin browser access fails after ${kind} account authorization`, async ({ page }) => {
  await login(page, kind, true);
  try {
    expect((await page.request.post("http://localhost:5018/__test/admin-state", { headers: { "x-isolated-test": "phase3-disposable-fixtures" }, data: { kind } })).status()).toBe(200);
    expect((await page.request.get(`${api}/admin/users`)).status()).toBe(403);
    await page.reload(); await expect(page).toHaveURL(/\/admin\/login/);
  } finally {
    await page.request.post("http://localhost:5018/__test/admin-state", { headers: { "x-isolated-test": "phase3-disposable-fixtures" }, data: { kind, restore: true } });
  }
});

test("Admin CSRF rejects missing and normal-session tokens for login and protected mutations", async ({ page }) => {
  await login(page, "alice");
  const normalCsrf = (await (await page.request.get(`${api}/auth/csrf`)).json()).csrfToken;
  await page.request.get(`${api}/admin/auth/csrf`);
  for (const token of [undefined, normalCsrf]) {
    const headers: Record<string, string> = { Origin: "http://localhost:3000" }; if (token) headers["X-CSRF-Token"] = token;
    expect((await page.request.post(`${api}/admin/auth/login`, { headers, data: { email: "admin@phase3.test", password } })).status()).toBe(403);
  }
  await login(page, "admin", true);
  const rows = (await (await page.request.get(`${api}/admin/users?search=alice@phase3.test`)).json()).items;
  expect((await page.request.post(`${api}/admin/users/${rows[0].id}/status`, { headers: { Origin: "http://localhost:3000", "X-CSRF-Token": normalCsrf }, data: { status: "disabled" } })).status()).toBe(403);
  expect((await page.request.get(`${api}/auth/me`)).status()).toBe(200);
});

test("OAuth entry points use distinct callbacks and reject crossed state without creating sessions", async ({ page }) => {
  const normalResponse = await page.request.get(`${api}/auth/google`, { maxRedirects: 0 });
  expect(normalResponse.status()).toBe(302);
  const normal = new URL(normalResponse.headers().location!);
  expect(normal.hostname).toBe("accounts.google.com");
  expect(normal.searchParams.get("redirect_uri")).toBe(`${api}/auth/google/callback`);
  const adminResponse = await page.request.get(`${api}/admin/auth/google`, { maxRedirects: 0 });
  expect(adminResponse.status()).toBe(302);
  const admin = new URL(adminResponse.headers().location!);
  expect(admin.searchParams.get("redirect_uri")).toBe(`${api}/admin/auth/google/callback`);
  expect(normal.searchParams.get("state")).not.toBe(admin.searchParams.get("state"));
  await page.goto(`${api}/admin/auth/google/callback?code=not-a-real-code&state=${normal.searchParams.get("state")}`);
  await expect(page).toHaveURL(/\/admin\/login\?error=google-failed/);
  expect((await page.request.get(`${api}/auth/me`)).status()).toBe(401);
  expect((await page.request.get(`${api}/admin/auth/me`)).status()).toBe(401);
  await page.goto(`${api}/auth/google/callback?code=not-a-real-code&state=${admin.searchParams.get("state")}`);
  expect((await page.request.get(`${api}/auth/me`)).status()).toBe(401);
});

test("Admin users pagination, literal search and supported filters reset pages", async ({ page }) => {
  await login(page, "admin", true); await page.goto("/admin/users");
  await expect(page.getByText(/Page 1 of/)).toBeVisible(); await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText(/Page 2 of/)).toBeVisible();
  await page.getByLabel("Search users").fill("Filter Person"); await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Filter by role").selectOption("user"); await page.getByLabel("Filter by status").selectOption("disabled");
  await expect(page.getByText("Page 1 of 3 · 41 records")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText("Page 2 of 3 · 41 records")).toBeVisible();
  await expect(page.getByLabel("Search users")).toHaveValue("Filter Person"); await expect(page.getByLabel("Filter by status")).toHaveValue("disabled");
  await page.getByLabel("Filter by status").selectOption("active"); await expect(page.getByText("No records found.")).toBeVisible(); await expect(page.getByText("Page 1 of 1 · 0 records")).toBeVisible();
});

test("Admin meeting, participant, recording and activity pages paginate with available filters", async ({ page }) => {
  await login(page, "admin", true);
  for (const endpoint of ["meetings", "participants", "recordings", "activity"]) {
    await page.goto(`/admin/${endpoint}`); await expect(page.getByText(/Page 1 of/)).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText(/Page 2 of/)).toBeVisible();
    if (endpoint === "meetings") { await page.getByLabel("Filter by meeting status").selectOption("active"); await expect(page.getByText(/Page 1 of/)).toBeVisible(); await expect(page.getByLabel("Filter by meeting status")).toHaveValue("active"); }
    if (endpoint === "participants") { await page.getByLabel("Filter by meeting ID").fill("alice-attended-0"); await page.getByRole("button", { name: "Apply filter" }).click(); await expect(page.getByText("Page 1 of 1 · 2 records")).toBeVisible(); }
  }
});


test("User hosted/attended, over-500 participant history, recordings and historical unavailable", async ({ page }) => {
  await login(page, "alice"); await page.goto("/dashboard/meetings");
  await expect(page.getByText("Historical coverage unknown", { exact: true })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Historical coverage unknown" })).toContainText("Unavailable");
  await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText("Page 2 of 2 · 25 records")).toBeVisible();
  await page.getByLabel("Meeting history type").selectOption("attended"); await expect(page.getByText("Page 1 of 26 · 501 records")).toBeVisible();
  await page.goto("/dashboard/participants");
  for (let pageNumber = 1; pageNumber < 26; pageNumber++) { await expect(page.getByText(`Page ${pageNumber} of 26 · 501 records`)).toBeVisible(); await page.getByRole("button", { name: "Next", exact: true }).click(); }
  await expect(page.getByText("Page 26 of 26 · 501 records")).toBeVisible(); await expect(page.getByRole("cell", { name: "Guest 0", exact: true })).toBeVisible();
  await page.goto("/dashboard/recordings"); await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText("Page 2 of 2 · 25 records")).toBeVisible();
  await expect(page.getByText(/Bob private/)).toHaveCount(0);
  const baseline = await (await page.request.get(`${api}/dashboard/meetings`)).json();
  expect(await (await page.request.get(`${api}/dashboard/meetings?userId=spoofed-bob`)).json()).toEqual(baseline);
});

test("User empty attended history is explicit and session remains authorized", async ({ page }) => {
  await login(page, "bob"); await page.goto("/dashboard/meetings"); await page.getByLabel("Meeting history type").selectOption("attended"); await expect(page.getByText("No records found.")).toBeVisible();
  expect((await page.request.get(`${api}/dashboard/meetings?type=attended`)).status()).toBe(200);
});

test("Admin recording deletion success/failure is audited and never returns storage details", async ({ page }) => {
  await login(page, "admin", true); await page.goto("/admin/recordings");
  page.once("dialog", dialog => dialog.accept());
  const success = page.locator("article").filter({ hasText: "Delete success fixture" });
  await expect(success).toBeVisible(); await success.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Delete success fixture", { exact: true })).toHaveCount(0);
  const failed = page.locator("article").filter({ hasText: "Delete failure fixture" });
  page.once("dialog", dialog => dialog.accept()); await failed.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The service is temporarily unavailable. Please retry." })).toBeVisible();
  const events = (await (await page.request.get(`${api}/admin/activity?search=Delete`)).json()).items;
  expect(events.some((event: { action: string; outcome: string }) => event.action === "admin.recording_deleted" && event.outcome === "succeeded")).toBe(true);
  expect(events.some((event: { action: string; outcome: string; errorCode?: string }) => event.action === "admin.recording_delete_failed" && event.outcome === "failed" && event.errorCode === "STORAGE_FAILURE")).toBe(true);
  expect(JSON.stringify(events)).not.toContain("private disposable B2 provider failure");
  expect(JSON.stringify(events)).not.toMatch(/objectKey|signedUrl|B2_APPLICATION_KEY/);
});
