import test from "node:test";
import assert from "node:assert/strict";
import {
  mergeConversationMessagesCopy,
  retryConversationCsrfCopy,
} from "../src/@modules/captions/updated/conversationCopy.ts";

const confirmed = (id, sequence = "1") => ({
  id,
  sequence,
  kind: "message",
  participantId: "participant-1",
  participantName: "Participant",
  text: "Hello",
  timestamp: 100,
});

test("provisional chat is replaced by its confirmed event without duplicates", () => {
  const provisional = { ...confirmed("message-1"), sequence: undefined, state: "provisional" };
  const first = mergeConversationMessagesCopy([], [], [provisional]);
  assert.equal(first.length, 1);
  const confirmedMessages = mergeConversationMessagesCopy([confirmed("message-1")], [], [provisional]);
  assert.equal(confirmedMessages.length, 1);
  assert.equal(confirmedMessages[0].state, undefined);
  assert.equal(confirmedMessages[0].sequence, "1");
});

test("failed retry keeps the same conversation event ID", () => {
  const failed = { ...confirmed("message-2"), sequence: undefined, state: "failed" };
  const retrying = { ...failed, state: "sending" };
  assert.equal(mergeConversationMessagesCopy([], [failed], []).at(0)?.id, "message-2");
  assert.equal(mergeConversationMessagesCopy([], [retrying], []).at(0)?.id, failed.id);
  assert.equal(retrying.text, failed.text);
});

test("a CSRF 403 is retried once and then fails", () => {
  let requestCount = 0;
  let tokenCount = 0;
  let cleared = 0;
  return retryConversationCsrfCopy(
    async () => `token-${++tokenCount}`,
    async (token) => {
      requestCount += 1;
      if (requestCount === 1) {
        assert.equal(token, "token-1");
        return { status: 403 };
      }
      assert.equal(token, "token-2");
      return { status: 403 };
    },
    () => { cleared += 1; },
  ).then((response) => {
    assert.equal(response.status, 403);
    assert.equal(requestCount, 2);
    assert.equal(tokenCount, 2);
    assert.equal(cleared, 1);
  });
});
