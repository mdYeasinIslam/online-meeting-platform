"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConnectionState, RoomEvent, type Room } from "livekit-client";
import type { CaptionSubmission } from "../types";
import { LiveKitCaptionTransport } from "../livekit-transport";
import { LiveKitChatTransportCopy } from "./LiveKitChatTransportCopy";
import { conversationRequestCopy, type ConversationPageCopy } from "./conversation-clientCopy";
import { CONVERSATION_VIEW_LIMIT, mergeConversationCopy, mergeConversationMessagesCopy, mergeLiveCaptions, projectConversationCopy, removeConfirmedTransientCopy, type ConversationEventCopy, type ConversationDisplayMessageCopy, type ConversationTransientMessageCopy } from "./conversationCopy";
import { appendCaption, CAPTION_HISTORY_LIMIT } from "../feed";
import type { CaptionItem } from "../types";

/** Mongo events are authoritative; reliable LiveKit packets are immediate sync hints.
 * A bounded incremental poll recovers packets missed during reconnect/disconnect. */
export function useMeetingConversationCopy(room: Room, roomId: string) {
  const [events, setEvents] = useState<ConversationEventCopy[]>([]);
  const [pendingMessages, setPendingMessages] = useState<ConversationTransientMessageCopy[]>([]);
  const [provisionalMessages, setProvisionalMessages] = useState<ConversationTransientMessageCopy[]>([]);
  const [liveCaptions, setLiveCaptions] = useState<CaptionItem[]>([]);
  const [persistenceMs, setPersistenceMs] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(""), [hasEarlier, setHasEarlier] = useState(false);
  const session = useRef<{ alive: boolean; controller: AbortController; chat: LiveKitChatTransportCopy; captions: LiveKitCaptionTransport; newest?: string; oldest?: string; sync: () => Promise<void> } | null>(null);
  const chatPublishQueue = useRef(Promise.resolve());
  const confirmEvents = useCallback((incoming: readonly ConversationEventCopy[]) => {
    if (!incoming.length) return;
    setEvents(current => mergeConversationCopy(current, incoming));
    setPendingMessages(current => removeConfirmedTransientCopy(current, incoming));
    setProvisionalMessages(current => removeConfirmedTransientCopy(current, incoming));
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const s = { alive: true, controller, chat: new LiveKitChatTransportCopy(room), captions: new LiveKitCaptionTransport(room), newest: undefined as string | undefined, oldest: undefined as string | undefined, sync: async () => {} };
    chatPublishQueue.current = Promise.resolve();
    session.current = s; setEvents([]); setPendingMessages([]); setProvisionalMessages([]); setLiveCaptions([]); setPersistenceMs(null); setHistoryError(""); setHasEarlier(false);
    let loading = false, again = false;
    s.sync = async () => {
      if (!s.alive) return;
      if (loading) { again = true; return; }
      loading = true;
      try {
        let more = true;
        for (let page = 0; more && page < 5 && s.alive; page++) {
          const incremental = !!s.newest;
          const result = await conversationRequestCopy<ConversationPageCopy>(roomId, incremental ? `?after=${s.newest}` : "", undefined, controller.signal);
          if (!s.alive) return;
          if (!incremental) { setHasEarlier(result.hasMore); s.oldest = result.events[0]?.sequence; }
          if (result.events.length) { s.newest = result.events.at(-1)!.sequence; confirmEvents(result.events); }
          more = incremental && result.hasMore;
        }
        setHistoryError("");
      } catch (failure) {
        if (s.alive) setHistoryError(failure instanceof Error ? failure.message : "Conversation history could not load. Please retry.");
      } finally {
        loading = false;
        if (again && s.alive) { again = false; void s.sync(); }
      }
    };
    const unsubChat = s.chat.subscribe((message) => {
      setProvisionalMessages(current => {
        const key = `${message.participantId}:${message.id}`;
        if (current.some(item => `${item.participantId}:${item.id}` === key)) return current;
        return [...current, { ...message, kind: "message", state: "provisional" }];
      });
      void s.sync();
    });
    const unsubCaptions = s.captions.subscribe(caption => {
      // LiveKit has already validated the packet and authenticated its sender.
      // Render it immediately; the database event will replace this optimistic copy.
      setLiveCaptions(items => appendCaption(items, caption, CAPTION_HISTORY_LIMIT));
      void s.sync();
    });
    const reconnect = () => { void s.sync(); };
    room.on(RoomEvent.Reconnected, reconnect);
    const timer = window.setInterval(() => { if (room.state === ConnectionState.Connected) void s.sync(); }, 5000);
    void s.sync();
    return () => { s.alive = false; controller.abort(); window.clearInterval(timer); room.off(RoomEvent.Reconnected, reconnect); unsubChat(); unsubCaptions(); s.chat.dispose(); s.captions.dispose(); if (session.current === s) session.current = null; };
  }, [confirmEvents, room, roomId]);

  const persist = useCallback(async (input: { id: string; kind: "message" | "sign"; text: string }, current: () => boolean = () => true) => {
    const s = session.current;
    if (!s?.alive || room.state !== ConnectionState.Connected || !current()) throw new Error("Reconnect before sending.");
    // Retrying an uncertain response uses the same event ID; persistence is idempotent.
    let failure: unknown;
    for (let attempt = 0; attempt < 3 && s.alive && current(); attempt++) {
      try {
        const result = await conversationRequestCopy<{ event: ConversationEventCopy }>(roomId, "", input, s.controller.signal);
        if (s.alive) confirmEvents([result.event]);
        return { event: result.event, s };
      } catch (e) {
        failure = e;
        if (e && typeof e === "object" && "status" in e && Number(e.status) >= 400 && Number(e.status) < 500) break;
        if (attempt < 2 && s.alive && current()) await new Promise(resolve => window.setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    throw failure instanceof Error ? failure : new Error("Conversation was not saved. Please retry.");
  }, [confirmEvents, room, roomId]);

  const send = useCallback(async (text: string, retryId?: string) => {
    const normalized = text.trim().normalize("NFC");
    if (!normalized) throw new Error("Enter a message of 1–2,000 characters.");
    const draft = { id: retryId ?? crypto.randomUUID(), text: normalized };
    const pendingMessage: ConversationTransientMessageCopy = {
      id: draft.id,
      participantId: room.localParticipant.identity,
      participantName: room.localParticipant.name?.trim() || "You",
      text: normalized,
      timestamp: Date.now(),
      kind: "message",
      state: "sending",
    };
    setPendingMessages(current => [...current.filter(item => item.id !== draft.id), pendingMessage]);
    setError("");
    try {
      const { event, s } = await persist({ ...draft, kind: "message" });
      setPendingMessages(current => current.filter(item => item.id !== draft.id));
      if (!s.alive) return;
      const publish = chatPublishQueue.current.then(() => s.chat.publish(event.text, { id: event.id, timestamp: event.timestamp }));
      chatPublishQueue.current = publish.catch(() => undefined);
      try { await publish; }
      catch { if (s.alive) setHistoryError("Message saved. Live delivery is reconnecting; meeting history will synchronize."); }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Message was not saved. Please retry.";
      setPendingMessages(current => current.map(item => item.id === draft.id ? { ...item, state: "failed" } : item));
      setError(message);
      throw e;
    }
  }, [persist, room]);

  const retryChat = useCallback((id: string) => {
    const failed = pendingMessages.find(item => item.id === id && item.state === "failed");
    if (!failed) return Promise.reject(new Error("This message is no longer available to retry."));
    return send(failed.text, failed.id);
  }, [pendingMessages, send]);

  const publish = useCallback(async (caption: CaptionSubmission, current: () => boolean = () => true) => {
    const s = session.current;
    if (!s?.alive || room.state !== ConnectionState.Connected || !current()) throw new Error("Reconnect before sending.");
    const persistenceStartedAt = performance.now();
    // Persistence retains the same CSRF checks, retry policy and event UUID, but
    // runs concurrently so database/API latency cannot delay live caption delivery.
    setPersistenceMs(null);
    void persist({ id: caption.id, kind: "sign", text: caption.text }, current).then(() => {
      if (s.alive) setPersistenceMs(performance.now() - persistenceStartedAt);
    }).catch(failure => {
      if (s.alive) {
        setPersistenceMs(performance.now() - persistenceStartedAt);
        setHistoryError(`Live caption was delivered, but could not be saved to meeting history: ${failure instanceof Error ? failure.message : "persistence failed"}. No duplicate live send was attempted.`);
      }
    });
    const liveKitStartedAt = performance.now();
    await s.captions.publish(caption);
    return { persistencePending: true, liveKitMs: performance.now() - liveKitStartedAt };
  }, [persist, room]);
  const loadEarlier = useCallback(async () => {
    const s = session.current; if (!s?.alive || !s.oldest) return;
    try {
      const page = await conversationRequestCopy<ConversationPageCopy>(roomId, `?before=${s.oldest}`, undefined, s.controller.signal);
      if (!s.alive) return;
      if (page.events.length) { s.oldest = page.events[0].sequence; confirmEvents(page.events); }
      setHasEarlier(page.hasMore); setHistoryError("");
    } catch (e) { if (s.alive) setHistoryError(e instanceof Error ? e.message : "Earlier history could not load."); }
  }, [confirmEvents, roomId]);
  const projection = useMemo(() => projectConversationCopy(events), [events]);
  const messages = useMemo<ConversationDisplayMessageCopy[]>(() => mergeConversationMessagesCopy(events, pendingMessages, provisionalMessages), [events, pendingMessages, provisionalMessages]);
  const captions = useMemo(() => mergeLiveCaptions(projection.captions, liveCaptions, CAPTION_HISTORY_LIMIT), [projection.captions, liveCaptions]);
  const chatPending = pendingMessages.some(message => message.state === "sending");
  return { ...projection, messages, captions, persistenceMs, send, publish, pending: chatPending, error, historyError, retryHistory: () => session.current?.sync(), retryChat, loadEarlier, hasEarlier: hasEarlier && events.length < CONVERSATION_VIEW_LIMIT };
}
