"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConnectionState, RoomEvent, type Room } from "livekit-client";
import type { CaptionSubmission } from "../types";
import { LiveKitCaptionTransport } from "../livekit-transport";
import { LiveKitChatTransportCopy } from "./LiveKitChatTransportCopy";
import { conversationRequestCopy, type ConversationPageCopy } from "./conversation-clientCopy";
import { CONVERSATION_VIEW_LIMIT, mergeConversationCopy, projectConversationCopy, type ConversationEventCopy } from "./conversationCopy";

/** Mongo events are authoritative; reliable LiveKit packets are immediate sync hints.
 * A bounded incremental poll recovers packets missed during reconnect/disconnect. */
export function useMeetingConversationCopy(room: Room, roomId: string) {
  const [events, setEvents] = useState<ConversationEventCopy[]>([]);
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(""), [hasEarlier, setHasEarlier] = useState(false);
  const session = useRef<{ alive: boolean; controller: AbortController; chat: LiveKitChatTransportCopy; captions: LiveKitCaptionTransport; newest?: string; oldest?: string; sync: () => Promise<void> } | null>(null);
  const retryChat = useRef<{ id: string; text: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const s = { alive: true, controller, chat: new LiveKitChatTransportCopy(room), captions: new LiveKitCaptionTransport(room), newest: undefined as string | undefined, oldest: undefined as string | undefined, sync: async () => {} };
    session.current = s; setEvents([]); setHistoryError(""); setHasEarlier(false); retryChat.current = null;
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
          if (result.events.length) { s.newest = result.events.at(-1)!.sequence; setEvents(current => mergeConversationCopy(current, result.events)); }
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
    const unsubChat = s.chat.subscribe(() => { void s.sync(); });
    const unsubCaptions = s.captions.subscribe(() => { void s.sync(); });
    const reconnect = () => { void s.sync(); };
    room.on(RoomEvent.Reconnected, reconnect);
    const timer = window.setInterval(() => { if (room.state === ConnectionState.Connected) void s.sync(); }, 5000);
    void s.sync();
    return () => { s.alive = false; controller.abort(); window.clearInterval(timer); room.off(RoomEvent.Reconnected, reconnect); unsubChat(); unsubCaptions(); s.chat.dispose(); s.captions.dispose(); if (session.current === s) session.current = null; };
  }, [room, roomId]);

  const persist = useCallback(async (input: { id: string; kind: "message" | "sign"; text: string }, current: () => boolean = () => true) => {
    const s = session.current;
    if (!s?.alive || room.state !== ConnectionState.Connected || !current()) throw new Error("Reconnect before sending.");
    // Retrying an uncertain response uses the same event ID; persistence is idempotent.
    let failure: unknown;
    for (let attempt = 0; attempt < 3 && s.alive && current(); attempt++) {
      try {
        const result = await conversationRequestCopy<{ event: ConversationEventCopy }>(roomId, "", input, s.controller.signal);
        if (s.alive) setEvents(existing => mergeConversationCopy(existing, [result.event]));
        return { event: result.event, s };
      } catch (e) {
        failure = e;
        if (e && typeof e === "object" && "status" in e && Number(e.status) >= 400 && Number(e.status) < 500) break;
        if (attempt < 2 && s.alive && current()) await new Promise(resolve => window.setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    throw failure instanceof Error ? failure : new Error("Conversation was not saved. Please retry.");
  }, [room, roomId]);

  const send = useCallback(async (text: string) => {
    if (pending) throw new Error("A message is already being saved.");
    setPending(true); setError("");
    const normalized = text.trim().normalize("NFC");
    const draft = retryChat.current?.text === normalized ? retryChat.current : { id: crypto.randomUUID(), text: normalized };
    retryChat.current = draft;
    try {
      const { event, s } = await persist({ ...draft, kind: "message" });
      retryChat.current = null;
      if (!s.alive) return;
      try { await s.chat.publish(event.text, { id: event.id, timestamp: event.timestamp }); }
      catch { if (s.alive) setHistoryError("Message saved. Live delivery is reconnecting; meeting history will synchronize."); }
    } catch (e) { setError(e instanceof Error ? e.message : "Message was not saved. Please retry."); throw e; }
    finally { setPending(false); }
  }, [pending, persist]);

  const publish = useCallback(async (caption: CaptionSubmission, current: () => boolean = () => true) => {
    const { event, s } = await persist({ id: caption.id, kind: "sign", text: caption.text }, current);
    if (!s.alive || !current()) return;
    try { await s.captions.publish({ ...caption, timestamp: event.timestamp }); }
    catch { if (s.alive) setHistoryError("Caption saved. Live delivery is reconnecting; meeting history will synchronize."); }
  }, [persist]);
  const loadEarlier = useCallback(async () => {
    const s = session.current; if (!s?.alive || !s.oldest) return;
    try {
      const page = await conversationRequestCopy<ConversationPageCopy>(roomId, `?before=${s.oldest}`, undefined, s.controller.signal);
      if (!s.alive) return;
      if (page.events.length) { s.oldest = page.events[0].sequence; setEvents(existing => mergeConversationCopy(existing, page.events)); }
      setHasEarlier(page.hasMore); setHistoryError("");
    } catch (e) { if (s.alive) setHistoryError(e instanceof Error ? e.message : "Earlier history could not load."); }
  }, [roomId]);
  const projection = useMemo(() => projectConversationCopy(events), [events]);
  return { ...projection, send, publish, pending, error, historyError, retryHistory: () => session.current?.sync(), loadEarlier, hasEarlier: hasEarlier && events.length < CONVERSATION_VIEW_LIMIT };
}
