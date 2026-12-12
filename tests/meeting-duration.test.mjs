import test from "node:test";
import assert from "node:assert/strict";
import { meetingDurationLabel } from "../src/@modules/dashboard/user/meeting-duration.ts";

const date = (seconds) => new Date(seconds * 1000).toISOString();
const now = Date.parse("2026-12-12T00:00:00.000Z");

test("prefers verified start/end timestamps and formats seconds", () => {
  assert.equal(meetingDurationLabel({ status: "ended", startedAt: date(10), createdAt: date(0), endedAt: date(59.729) }, now), "49 seconds");
});

test("uses a clearly marked creation-to-end estimate when startedAt is absent", () => {
  assert.equal(meetingDurationLabel({ status: "ended", startedAt: null, createdAt: date(0), endedAt: date(49.729) }, now), "Since creation · 49 seconds (estimated)");
});

test("ongoing meetings use verified start time before creation estimate", () => {
  assert.equal(meetingDurationLabel({ status: "active", startedAt: date(now / 1000 - 125), createdAt: date(now / 1000 - 300), endedAt: null }, now), "Ongoing · 2 minutes 5 seconds");
  assert.equal(meetingDurationLabel({ status: "active", startedAt: null, createdAt: date(now / 1000 - 49.729), endedAt: null }, now), "Estimated since creation · 49 seconds");
});

test("missing, invalid, future, and negative timestamp ranges remain unavailable", () => {
  assert.equal(meetingDurationLabel({ status: "ended", startedAt: null, createdAt: null, endedAt: null }, now), "Unavailable");
  assert.equal(meetingDurationLabel({ status: "ended", startedAt: "bad-date", createdAt: "bad-date", endedAt: date(5) }, now), "Unavailable");
  assert.equal(meetingDurationLabel({ status: "ended", startedAt: date(10), createdAt: date(0), endedAt: date(5) }, now), "Unavailable");
  assert.equal(meetingDurationLabel({ status: "active", startedAt: date(now / 1000 + 10), createdAt: date(0), endedAt: null }, now), "Unavailable");
});
