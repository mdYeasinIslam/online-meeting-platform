/** Server-authoritative, text-only conversation projection shared by both tabs. */
export interface ConversationEventCopy {
  id: string; sequence: string; kind: "message" | "sign";
  participantId: string; participantName: string; text: string; timestamp: number;
}
export type ConversationTransientStateCopy = "sending" | "failed" | "provisional";
export type ConversationTransientMessageCopy = Omit<ConversationEventCopy, "sequence" | "kind"> & {
  kind: "message";
  state: ConversationTransientStateCopy;
};
export type ConversationDisplayMessageCopy = Omit<ConversationEventCopy, "sequence"> & {
  sequence?: string;
  state?: ConversationTransientStateCopy;
};

export function conversationKeyCopy(event: Pick<ConversationEventCopy, "participantId" | "id">) {
  return `${event.participantId}:${event.id}`;
}

export async function retryConversationCsrfCopy<T extends { status: number }>(
  getToken: () => Promise<string>,
  request: (token: string) => Promise<T>,
  clearToken: () => void,
) {
  let alreadyRetried = false;
  while (true) {
    const response = await request(await getToken());
    if (response.status === 403 && !alreadyRetried) {
      alreadyRetried = true;
      clearToken();
      continue;
    }
    return response;
  }
}

export function removeConfirmedTransientCopy<T extends ConversationTransientMessageCopy>(
  transient: readonly T[],
  confirmed: readonly ConversationEventCopy[],
) {
  const confirmedKeys = new Set(confirmed.map(conversationKeyCopy));
  return transient.filter((message) => !confirmedKeys.has(conversationKeyCopy(message)));
}

/** Keep server events in sequence order, then show unsaved/live messages by time. */
export function mergeConversationMessagesCopy(
  confirmed: readonly ConversationEventCopy[],
  pending: readonly ConversationTransientMessageCopy[],
  provisional: readonly ConversationTransientMessageCopy[],
): ConversationDisplayMessageCopy[] {
  const confirmedMessages = confirmed.filter((event) => event.kind === "message");
  const confirmedKeys = new Set(confirmedMessages.map(conversationKeyCopy));
  const transient = new Map<string, ConversationTransientMessageCopy>();
  for (const message of [...pending, ...provisional]) {
    const key = conversationKeyCopy(message);
    if (!confirmedKeys.has(key)) transient.set(key, message);
  }
  return [
    ...confirmedMessages,
    ...[...transient.values()].sort((a, b) => a.timestamp - b.timestamp),
  ];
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
/** Merge authenticated live packets with persisted history without showing local echoes twice. */
export function mergeLiveCaptions(persisted: readonly import("../types").CaptionItem[], live: readonly import("../types").CaptionItem[], limit = 200) {
  const captions = new Map(persisted.map(caption => [caption.id, caption]));
  for (const caption of live) if (!captions.has(caption.id)) captions.set(caption.id, caption);
  return [...captions.values()].sort((a, b) => a.timestamp - b.timestamp).slice(-limit);
}
