"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  Loader2,
  MessageCircle,
  Send,
  Users,
  X,
  MoreVertical,
} from "lucide-react";
import type { ConversationDisplayMessageCopy } from "@/src/@modules/captions/updated/conversationCopy";
import CaptionPanelCopy from "@/src/@modules/captions/updated/CaptionPanelCopy";
import type { CaptionItem } from "@/src/@modules/captions/types";
import type { SignComposerState } from "@/src/@modules/sign-recognition/useSignComposer";
import SignCaptionComposerCopy from "@/src/@modules/sign-recognition/components/updated/SignCaptionComposerCopy";
import { cn } from "@/src/@libs/utils/cn";

type Tab = "message" | "sign" | "participants";

function timeLabel(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MeetingSidebarCopy({
  messages,
  captions,
  composer,
  localParticipantId,
  chatError,
  chatPending,
  onSendChat,
  onRetryChat,
  open,
  onOpen,
  onClose,
  activeTab,
  onTabChange,
  connected,
  participants,
  onModerate,
  pendingModeration,
  phraseControls,
  historyError,
  onRetryHistory,
  hasEarlier,
  onLoadEarlier,
}: {
  messages: readonly ConversationDisplayMessageCopy[];
  captions: readonly CaptionItem[];
  composer: SignComposerState;
  localParticipantId: string;
  chatError: string;
  chatPending: boolean;
  onSendChat: (text: string) => Promise<void>;
  onRetryChat: (id: string) => Promise<void>;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  connected: boolean;
  participants: {
    identity: string;
    name: string;
    host: boolean;
    microphone: boolean;
    camera: boolean;
  }[];
  onModerate: (
    identity: string,
    action:
      | "mute-microphone"
      | "turn-off-camera"
      | "unmute-microphone"
      | "turn-on-camera"
      | "remove",
  ) => void;
  pendingModeration: { identity: string; action: string }[];
  phraseControls?: ReactNode;
  historyError?: string;
  onRetryHistory?: () => void;
  hasEarlier?: boolean;
  onLoadEarlier?: () => void;
}) {
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  // The shared feed already applies canonical server sequence ordering. Do not
  // reorder by wall-clock timestamps, which can differ across API processes.
  const chronological = messages;
  const lastMessage = chronological.at(-1)?.id;

  useEffect(() => {
    if (followLatest.current && scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [lastMessage, open, activeTab]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText("");
    try {
      await onSendChat(message);
      followLatest.current = true;
    } catch {
      // The shared hook exposes the transport error and retains the typed message.
    }
  }

  return (
    <>
      {!open && (
        <>
          <button
            type="button"
            title="Open chat"
            aria-label="Open chat"
            onClick={() => {
              onTabChange("message");
              onOpen();
            }}
            className="absolute bottom-5 right-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#3c4048] shadow-xl transition-colors hover:bg-[#50545d] cursor-pointer"
          >
            <MessageCircle size={21} />
            {messages.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px]">
                {Math.min(messages.length, 99)}
              </span>
            )}
          </button>
          <button
            type="button"
            title="Open participants"
            aria-label="Open participants"
            onClick={() => {
              onTabChange("participants");
              onOpen();
            }}
            className="absolute bottom-5 right-[4.5rem] z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#3c4048] shadow-xl transition-colors hover:bg-[#50545d] cursor-pointer"
          >
            <Users size={21} />
            <span className="sr-only">{participants.length} participants</span>
          </button>
        </>
      )}
      {open && (
        <button
          aria-label="Close chat drawer"
          onClick={onClose}
          className="fixed inset-0 z-20 bg-black/45 lg:hidden"
        />
      )}
      <aside
        aria-label="Meeting chat and sign messages"
        className={`${open ? "flex translate-x-0" : "hidden translate-x-full"} fixed bottom-24 right-0 top-0 z-30 w-full flex-col border-l border-white/10 bg-[#17191f] shadow-2xl transition-transform duration-200 sm:w-[min(100vw,25rem)] lg:static lg:bottom-auto lg:top-auto lg:z-10 h-full lg:h-full lg:w-96 lg:shrink-0 lg:rounded-2xl lg:border lg:shadow-lg ${open ? "lg:flex" : "lg:hidden"}`}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="font-semibold">
            {activeTab === "participants"
              ? `Participants (${participants.length})`
              : "Meeting conversation"}
          </h2>
          <button
            title="Close sidebar"
            aria-label="Close sidebar"
            onClick={onClose}
            className="rounded-full p-2 hover:bg-white/10 cursor-pointer"
          >
            <X size={19} />
          </button>
        </header>
        <div
          role="tablist"
          aria-label="Conversation type"
          className="grid shrink-0 grid-cols-3 border-b border-white/10 px-3"
        >
          <button
            role="tab"
            aria-selected={activeTab === "message"}
            onClick={() => onTabChange("message")}
            // className={`border-b-2 px-3 py-3 text-sm ${activeTab === "message" ? "border-blue-400 text-white" : "border-transparent text-slate-400"}`}
            className={cn(
              "border-b-2 px-3 py-3 text-sm cursor-pointer",
              activeTab === "message"
                ? "border-(--color-primary-400) text-white"
                : "border-transparent text-slate-400",
            )}
          >
            Message
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "sign"}
            onClick={() => onTabChange("sign")}
            // className={`border-b-2 px-3 py-3 text-sm ${activeTab === "sign" ? "border-blue-400 text-white" : "border-transparent text-slate-400"}`}
            className={cn(
              "border-b-2 px-3 py-3 text-sm cursor-pointer",
              activeTab === "sign"
                ? "border-(--color-primary-400) text-white"
                : "border-transparent text-slate-400",
            )}
          >
            Sign Message
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "participants"}
            onClick={() => onTabChange("participants")}
            className={cn(
              "border-b-2 px-3 py-3 text-sm cursor-pointer",
              activeTab === "participants"
                ? "border-(--color-primary-400) text-white"
                : "border-transparent text-slate-400",
            )}
          >
            Participants
          </button>
        </div>
        {activeTab === "participants" ? (
          <div
            className="min-h-0 flex-1 overflow-y-auto p-3"
            aria-label="Connected participants"
          >
            <ul className="space-y-2">
              {participants.map((person) => (
                <li
                  key={person.identity}
                  className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-white/5"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-600 font-semibold">
                    {person.name.trim().slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">
                      {person.name}
                    </span>
                    <span className="text-xs text-slate-400">
                      {person.host ? "Host" : "Participant"} ·{" "}
                      {person.microphone ? "Mic on" : "Mic off"} ·{" "}
                      {person.camera ? "Camera on" : "Camera off"}
                    </span>
                  </span>
                  {person.host && (
                    <span className="flex gap-2 text-slate-300">
                      <span
                        aria-label={
                          person.microphone ? "Microphone on" : "Microphone off"
                        }
                      >
                        {person.microphone ? "Mic" : "Mic off"}
                      </span>
                    </span>
                  )}
                  {!person.host &&
                    localParticipantId ===
                      participants.find((p) => p.host)?.identity && (
                      <details className="relative">
                        <summary
                          className="list-none rounded p-2 hover:bg-white/10 cursor-pointer"
                          aria-label={`Actions for ${person.name}`}
                        >
                          <MoreVertical size={18} />
                        </summary>
                        <div className="absolute right-0 z-40 mt-1 w-48 rounded-lg border border-white/10 bg-[#20232b] p-1 shadow-xl">
                          <button
                            onClick={(event) => {
                              event.currentTarget
                                .closest("details")
                                ?.removeAttribute("open");
                              onModerate(
                                person.identity,
                                person.microphone
                                  ? "mute-microphone"
                                  : "unmute-microphone",
                              );
                            }}
                            disabled={pendingModeration.some(
                              (item) =>
                                item.identity === person.identity &&
                                item.action.includes("microphone"),
                            )}
                            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                          >
                            {pendingModeration.some(
                              (item) =>
                                item.identity === person.identity &&
                                item.action.includes("microphone"),
                            ) && <Loader2 size={14} className="animate-spin" />}
                            {person.microphone
                              ? "Mute microphone"
                              : "Allow microphone"}
                          </button>
                          <button
                            onClick={(event) => {
                              event.currentTarget
                                .closest("details")
                                ?.removeAttribute("open");
                              onModerate(
                                person.identity,
                                person.camera
                                  ? "turn-off-camera"
                                  : "turn-on-camera",
                              );
                            }}
                            disabled={pendingModeration.some(
                              (item) =>
                                item.identity === person.identity &&
                                item.action.includes("camera"),
                            )}
                            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                          >
                            {pendingModeration.some(
                              (item) =>
                                item.identity === person.identity &&
                                item.action.includes("camera"),
                            ) && <Loader2 size={14} className="animate-spin" />}
                            {person.camera ? "Turn off camera" : "Allow camera"}
                          </button>
                          <button
                            onClick={(event) => {
                              event.currentTarget
                                .closest("details")
                                ?.removeAttribute("open");
                              onModerate(person.identity, "remove");
                            }}
                            className="block w-full rounded px-3 py-2 text-left text-sm text-red-300 hover:bg-red-950/50  cursor-pointer"
                          >
                            Remove from meetingfdf
                          </button>
                        </div>
                      </details>
                    )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            {historyError && (
              <p role="status" className="px-4 py-2 text-xs text-amber-200">
                {historyError}{" "}
                <button className="underline" onClick={onRetryHistory}>
                  Retry history
                </button>
              </p>
            )}
            {hasEarlier && (
              <button
                className="px-4 py-2 text-xs underline"
                onClick={onLoadEarlier}
              >
                Load earlier conversation
              </button>
            )}
            {activeTab === "message" ? (
              <>
                <div
                  ref={scrollRef}
                  role="log"
                  aria-live="polite"
                  aria-relevant="additions"
                  className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
                  onScroll={(event) => {
                    const element = event.currentTarget;
                    followLatest.current =
                      element.scrollHeight -
                        element.scrollTop -
                        element.clientHeight <
                      64;
                  }}
                >
                  {!chronological.length && (
                    <p className="py-10 text-center text-sm text-slate-400">
                      Messages sent here are visible to everyone currently in
                      this meeting.
                    </p>
                  )}
                  {chronological.map((message) => {
                    const own = message.participantId === localParticipantId;
                    const transient = message.state;
                    return (
                      <article
                        key={`${message.participantId}:${message.id}`}
                        data-message-id={`${message.participantId}:${message.id}`}
                        className={`max-w-[90%] rounded-2xl px-3 py-2 ${own ? "ml-auto bg-(--color-primary-800)/50" : "mr-auto bg-[#292c34]"}`}
                      >
                        <div className="mb-1 flex items-center gap-2 text-xs text-blue-100/80">
                          <strong className="max-w-40 truncate">
                            {own ? "You" : message.participantName}
                          </strong>
                          <time
                            dateTime={new Date(message.timestamp).toISOString()}
                          >
                            {timeLabel(message.timestamp)}
                          </time>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-sm font-semibold">
                          {message.text}
                        </p>
                        {transient === "sending" && (
                          <span className="mt-1 block text-[11px] text-slate-400">Sending…</span>
                        )}
                        {transient === "provisional" && (
                          <span className="mt-1 block text-[11px] text-slate-400">Sending…</span>
                        )}
                        {transient === "failed" && (
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-amber-300">
                            <span>Could not send</span>
                            <button
                              type="button"
                              className="underline cursor-pointer"
                              onClick={() => void onRetryChat(message.id)}
                            >
                              Retry
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
                <form
                  onSubmit={(event) => void submit(event)}
                  className="shrink-0 border-t border-white/10 p-3"
                >
                  {chatError && (
                    <p role="alert" className="mb-2 text-xs text-amber-300">
                      {chatError}
                    </p>
                  )}
                  <div className="flex items-center gap-2 rounded-full bg-[#292c34] p-1.5 pl-4 focus-within:ring-2 focus-within:ring-(--color-primary-500)">
                    <input
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      maxLength={2_000}
                      placeholder="Send a message to everyone"
                      aria-label="Message everyone in the meeting"
                      className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      title="Send message"
                      aria-label="Send message"
                      disabled={!text.trim() || !connected}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--color-primary-500) hover:bg-(--color-primary-800) disabled:bg-slate-700 disabled:text-slate-500 cursor-pointer transition-colors"
                    >
                      {chatPending ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <Send size={17} />
                      )}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto">
                <CaptionPanelCopy
                  captions={captions}
                  localParticipantId={localParticipantId}
                />
                {phraseControls ?? (
                  <SignCaptionComposerCopy
                    composer={composer}
                    connected={connected}
                  />
                )}
              </div>
            )}
          </>
        )}
      </aside>
    </>
  );
}
