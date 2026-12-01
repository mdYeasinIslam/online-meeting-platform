/** Server-authoritative, text-only conversation projection shared by both tabs. */
export interface ConversationEventCopy {
  id: string; sequence: string; kind: "message" | "sign";
  participantId: string; participantName: string; text: string; timestamp: number;
}
export const CONVERSATION_VIEW_LIMIT = 500;
export function mergeConversationCopy(current: readonly ConversationEventCopy[], incoming: readonly ConversationEventCopy[], limit = CONVERSATION_VIEW_LIMIT) {
  const events = new Map(current.map(e => [`${e.participantId}:${e.id}`, e]));
  for (const event of incoming) {
    if (!/^[1-9][0-9]*$/.test(event.sequence) || !Number.isSafeInteger(Number(event.sequence)) || !event.id || !event.participantId || !event.participantName || !["message", "sign"].includes(event.kind) || !event.text.trim() || !Number.isSafeInteger(event.timestamp)) continue;
    events.set(`${event.participantId}:${event.id}`, event);
  }
  return [...events.values()].sort((a, b) => Number(a.sequence) - Number(b.sequence)).slice(-limit);
}
export function projectConversationCopy(events: readonly ConversationEventCopy[]) {
  return {
    messages: events.filter(e => e.kind === "message"),
    captions: events.filter(e => e.kind === "sign").map(e => ({ ...e, id: `${e.participantId}:${e.id}`, source: "sign" as const })),
  };
}
