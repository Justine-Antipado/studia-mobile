// ai-chat-store.ts — the open conversations for this run of the app: the general one and one per
// class. Kept outside the screen so switching the class dropdown back and forth loses nothing, and a
// reply that arrives meanwhile lands in the conversation that asked.
import { useCallback, useSyncExternalStore } from "react";

import type { ChatMessage } from "@/features/shared-screens/components/ai-chat-thread";
import { aiChatRepository } from "@/features/shared-screens/data/ai-chat-repository";
import type { ChatAttachment } from "@/features/shared-screens/logic/ai-attachment";

/** A file waiting in the composer; `path` is set once uploaded. */
type PendingFile = ChatAttachment & { path: string | null };

type Chat = {
  messages: ChatMessage[];
  sending: boolean;
  threadId: string | null;
  file: PendingFile | null;
  /** The last file that was sent: goes with follow-up questions so the AI can still read it. */
  sentPath: string | null;
};

const EMPTY: Chat = { messages: [], sending: false, threadId: null, file: null, sentPath: null };
/** Sent when a file goes out with nothing typed. */
const FILE_ONLY_PROMPT = "Please explain this file.";
const chats = new Map<string, Chat>();
const listeners = new Set<() => void>();

const read = (key: string) => chats.get(key) ?? EMPTY;

function update(key: string, change: (chat: Chat) => Chat) {
  chats.set(key, change(read(key)));
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

function setFile(key: string, file: ChatAttachment | null) {
  const current = read(key);
  if (current.sending) return;
  if (current.file?.path) void aiChatRepository.discard(current.file.path);
  update(key, (c) => ({ ...c, file: file ? { ...file, path: null } : null }));
}

async function send(key: string, classId: string | null, typed: string): Promise<void> {
  const current = read(key);
  const file = current.file;
  const text = typed.trim() || (file ? FILE_ONLY_PROMPT : "");
  if (current.sending || !text) return;
  const stamp = Date.now();
  const pendingId = `${stamp}-ai`;
  update(key, (c) => ({
    ...c,
    sending: true,
    file: null, // it moves into the message; a failed send puts it back
    messages: [
      ...c.messages,
      { id: String(stamp), from: "user", text, fileName: file?.name },
      { id: pendingId, from: "ai", text: "Thinking…" },
    ],
  }));

  const answer = (ok: boolean, reply: string, patch: Partial<Chat>) =>
    update(key, (c) => ({
      ...c,
      ...patch,
      sending: false,
      messages: c.messages.map((m) => (m.id === pendingId ? { id: ok ? pendingId : `${stamp}-err`, from: "ai", text: reply } : m)),
    }));

  let path = file?.path ?? null;
  if (file && !path) {
    const up = await aiChatRepository.upload(file);
    if (!up.ok) return answer(false, up.error.message, { file });
    path = up.value;
  }

  // No history: the server keeps the thread (ai_chat_messages) and reads it back itself.
  const res = await aiChatRepository.send({
    classId,
    threadId: current.threadId,
    message: text,
    filePath: path ?? current.sentPath,
    followUp: !file,
  });
  if (!res.ok) return answer(false, res.error.message, { file: file ? { ...file, path } : null });
  if (path && current.sentPath) void aiChatRepository.discard(current.sentPath);
  answer(true, res.value.reply, { threadId: res.value.threadId, sentPath: path ?? current.sentPath });
}

/** `owner` keeps one account's conversation from showing to the next one on the same phone. */
export function useAiChat(owner: string, classId: string | null) {
  const key = `${owner}:${classId ?? "~general"}`;
  const chat = useSyncExternalStore(subscribe, () => read(key));
  const sendMessage = useCallback((text: string) => send(key, classId, text), [key, classId]);
  const attach = useCallback((file: ChatAttachment) => setFile(key, file), [key]);
  const removeFile = useCallback(() => setFile(key, null), [key]);
  return { messages: chat.messages, sending: chat.sending, file: chat.file, send: sendMessage, attach, removeFile };
}
