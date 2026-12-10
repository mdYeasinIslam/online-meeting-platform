import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as paging from "../src/@modules/dashboard/shared/pagination.ts";

// Render the actual small TSX controls with the existing Node test runner; no
// browser, DOM emulation, or additional test dependency is required.
const file = new URL("../src/@modules/dashboard/shared/Pagination.tsx", import.meta.url);
const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const compiled = { exports: {} };
const require = createRequire(import.meta.url);
vm.runInNewContext(code, { exports: compiled.exports, require: name => name === "./pagination" ? paging : require(name) });
const { default: Pagination, LoadState } = compiled.exports;
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const tick = () => new Promise(resolve => setImmediate(resolve));

test("page changes preserve supported filters and changing a filter resets page once", () => {
  let query = { page: 3, filters: { search: "A & B", role: "user", status: "active" } };
  const page = new URL(paging.pagePath("/users", { ...query, page: 4 }), "http://test");
  assert.equal(page.searchParams.get("page"), "4"); assert.equal(page.searchParams.get("search"), "A & B");
  assert.equal(page.searchParams.get("role"), "user"); assert.equal(page.searchParams.get("status"), "active");
  query = paging.withFilters(query, { status: "disabled" });
  assert.equal(query.page, 1); assert.equal(query.filters.search, "A & B");
  assert.equal(paging.pagePath("/participants", { page: 2, filters: { meetingId: "room-123" } }), "/participants?page=2&meetingId=room-123");
  assert.equal(paging.withFilters({ page: 26, filters: { type: "hosted" } }, { type: "attended" }).page, 1);
});

test("pagination renders reliable totals and correctly disables first/last/loading controls", () => {
  const first = render(Pagination, { page: 1, metadata: { page: 1, pageSize: 20, total: 41, hasMore: true }, loading: false, onPage() {} });
  assert.match(first, /Page 1 of 3 · 41 records/); assert.equal((first.match(/disabled=""/g) ?? []).length, 1);
  const last = render(Pagination, { page: 3, metadata: { page: 3, pageSize: 20, total: 41, hasMore: false }, loading: false, onPage() {} });
  assert.equal((last.match(/disabled=""/g) ?? []).length, 1);
  const loading = render(Pagination, { page: 2, loading: true, onPage() {} });
  assert.equal((loading.match(/disabled=""/g) ?? []).length, 2); assert.doesNotMatch(loading, /records| of /);
  assert.equal(paging.pageLabel(1, { page: 1, pageSize: 20, total: 0, hasMore: false }), "Page 1 of 1 · 0 records");
});

test("actual state controls render loading, empty and retryable API errors", () => {
  assert.match(render(LoadState, { loading: true, empty: true, reload() {} }), /role="status".*Loading/);
  assert.match(render(LoadState, { loading: false, empty: true, reload() {} }), /No records found/);
  const error = render(LoadState, { loading: false, empty: true, error: "Server unavailable", reload() {} });
  assert.match(error, /role="alert"/); assert.match(error, /Server unavailable/); assert.match(error, /Retry/); assert.doesNotMatch(error, /No records/);
});

test("request cleanup prevents duplicate setup dispatch and stale page results", async () => {
  let calls = 0;
  const results = [];
  const load = async () => { calls++; return "current"; };
  const cancel = paging.requestDashboard(load, value => results.push(value));
  cancel();
  const cleanup = paging.requestDashboard(load, value => results.push(value));
  await tick(); assert.equal(calls, 1); assert.deepEqual(results, [{ data: "current" }]); cleanup();
  let finish;
  const cancelOld = paging.requestDashboard(() => new Promise(resolve => { finish = resolve; }), value => results.push(value));
  await tick(); cancelOld();
  paging.requestDashboard(async () => "new page", value => results.push(value));
  finish("old page"); await tick();
  assert.deepEqual(results, [{ data: "current" }, { data: "new page" }]);
});

test("API errors settle once; abort failures never overwrite a new request", async () => {
  const results = [];
  paging.requestDashboard(async () => { throw new Error("API failed"); }, value => results.push(value));
  await tick(); assert.deepEqual(results, [{ error: "API failed" }]);
  let fail;
  const cancel = paging.requestDashboard(() => new Promise((_, reject) => { fail = reject; }), value => results.push(value));
  await tick(); cancel(); fail(new Error("Aborted")); await tick(); assert.equal(results.length, 1);
});

test("attendance labels distinguish unavailable, confirmed zero and observed unknown coverage", () => {
  assert.equal(paging.attendanceLabel({ state: "unavailable", coverage: "unknown", intervalCount: null }), "Unavailable");
  assert.equal(paging.attendanceLabel({ state: "confirmed_zero", coverage: "complete", intervalCount: 0 }), "0 (confirmed)");
  assert.equal(paging.attendanceLabel({ state: "available", coverage: "unknown", intervalCount: 2 }), "2 observed intervals · coverage unknown");
  assert.equal(paging.attendanceLabel(), "Unavailable");
});
