// ai-chat-repository.ts — STUDIA AI chat. The reply comes from studia-api (api/ai/chat), which holds
// the AI key, applies a per-user hourly limit and stores the thread in ai_chat_messages. With a class
// it checks that the caller belongs to it and answers from that class's lessons only; without one it
// is a general study assistant. An attached file is uploaded to the caller's own chat folder first.
import { z } from "zod";

import { appError, type Result } from "@/core/data/errors/app-error";
import { ok } from "@/core/data/errors/app-error";
import { callAi } from "@/core/data/supabase/ai-api";
import { db, guard, must, mustOk, myId } from "@/core/data/supabase/remote";
import { MAX_CHAT_FILE_BYTES, type ChatAttachment } from "@/features/shared-screens/logic/ai-attachment";

export type ChatReply = { threadId: string; reply: string };

/** One past conversation. `id` is the stored thread id ("<classId or ~general>:<threadId>"). */
export type ChatSession = {
  id: string;
  /** What the chat endpoint takes as `threadId` to continue it. */
  threadId: string;
  /** Null for the general chat. */
  classId: string | null;
  /** "CODE · Title"; null for the general chat. */
  classLabel: string | null;
  /** The first question asked in it. */
  title: string;
  lastAt: string;
};

export type StoredMessage = { id: string; from: "user" | "ai"; text: string; fileName?: string };

/** A reopened conversation: its messages and the last file sent in it (for follow-up questions). */
export type SessionContent = { messages: StoredMessage[]; filePath: string | null };

export interface AiChatRepository {
  /**
   * Sends `message`; `classId` null is the general chat, `threadId` groups one conversation and
   * `filePath` is what `upload` returned. `followUp` marks a file that went with an earlier message:
   * the server then answers without it if it is gone instead of failing.
   *
   * The history is NOT sent: the server reads the thread back from `ai_chat_messages`. Passing it
   * from here meant the request could claim the AI had said something it never said, and the claim
   * was then stored as part of the conversation.
   */
  send(input: {
    classId: string | null;
    threadId: string | null;
    message: string;
    filePath: string | null;
    followUp: boolean;
    /** The file's own name, stored with the message so the history can show it. */
    fileName?: string;
  }): Promise<Result<ChatReply>>;
  /** Stores the file where only its owner can read it; returns its path. */
  upload(file: ChatAttachment): Promise<Result<string>>;
  /** Best effort removal of an uploaded file the user no longer wants attached. */
  discard(path: string): Promise<void>;
  /**
   * The caller's past conversations, newest activity first: the general ones and those of every
   * class the caller still owns or is enrolled in, archived ones included (my_ai_chat_sessions).
   */
  listSessions(): Promise<Result<ChatSession[]>>;
  /** The messages of one conversation (`ChatSession.id`), oldest first, with their files. */
  loadSession(id: string): Promise<Result<SessionContent>>;
  /** Deletes one conversation and the files sent in it, for good. */
  deleteSession(id: string): Promise<Result<void>>;
}

const Reply = z.object({ threadId: z.string(), reply: z.string() });
/** Conversations listed in the history. */
const SESSION_LIMIT = 100;
/** The newest messages shown when a conversation is reopened. */
const SESSION_MESSAGES = 200;

/** The server stores threads as "<classId or ~general>:<uuid>" (studia-api/src/ai/chat.ts). */
function threadPart(stored: string): string | null {
  const threadId = stored.slice(stored.indexOf(":") + 1);
  return threadId.length >= 8 && threadId.length <= 64 && stored.includes(":") ? threadId : null;
}
type MessageRow = {
  id: string;
  sender: "user" | "ai";
  body: string;
  created_at: string;
  file_path: string | null;
  file_name: string | null;
};

/** The server may have to read files before answering (its limit is 60 s). */
const CHAT_TIMEOUT_MS = 65_000;
const BUCKET = "submissions";
const EXTENSION: Record<ChatAttachment["mimeType"], string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

class RemoteAiChatRepository implements AiChatRepository {
  async send({ classId, threadId, message, filePath, followUp, fileName }: Parameters<AiChatRepository["send"]>[0]) {
    const name = !followUp && fileName ? fileName.slice(0, 200) : undefined;
    const body = {
      message,
      ...(classId ? { classId } : {}),
      ...(threadId ? { threadId } : {}),
      ...(filePath ? { file: { path: filePath, followUp, ...(name ? { name } : {}) } } : {}),
    };
    const res = await callAi("chat", body, Reply, CHAT_TIMEOUT_MS);
    return res.ok ? ok(res.value) : res;
  }

  upload(file: ChatAttachment): Promise<Result<string>> {
    return guard(async () => {
      const me = await myId();
      const path = `${me}/ai/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}.${EXTENSION[file.mimeType]}`;
      let bytes: ArrayBuffer;
      try {
        bytes = await (await fetch(file.uri)).arrayBuffer();
      } catch {
        throw appError("validation", "Could not read that file. Attach it again.", false);
      }
      if (bytes.byteLength > MAX_CHAT_FILE_BYTES) throw appError("validation", "That file is larger than 10 MB.", false);
      const up = await db().storage.from(BUCKET).upload(path, bytes, { contentType: file.mimeType, upsert: false });
      if (up.error) throw up.error;
      return path;
    });
  }

  async discard(path: string): Promise<void> {
    await guard(async () => {
      await db().storage.from(BUCKET).remove([path]);
    });
  }

  listSessions(): Promise<Result<ChatSession[]>> {
    return guard(async () => {
      // The database decides which class conversations may still be continued (migration 051).
      const rows = must(await db().rpc("my_ai_chat_sessions", { p_limit: SESSION_LIMIT })) as {
        thread_id: string;
        class_id: string | null;
        class_label: string | null;
        title: string;
        last_at: string;
      }[];
      return rows.flatMap<ChatSession>((r) => {
        const threadId = threadPart(r.thread_id);
        return threadId
          ? [{ id: r.thread_id, threadId, classId: r.class_id, classLabel: r.class_label, title: r.title, lastAt: r.last_at }]
          : [];
      });
    });
  }

  loadSession(id: string): Promise<Result<SessionContent>> {
    return guard(async () => {
      const me = await myId();
      const rows = must(
        await db()
          .from("ai_chat_messages")
          .select("id, sender, body, created_at, file_path, file_name")
          .eq("user_id", me)
          .eq("thread_id", id)
          .order("created_at", { ascending: false })
          .limit(SESSION_MESSAGES),
      ) as MessageRow[];
      if (rows.length === 0) throw appError("not_found", "This conversation no longer exists.", false);
      // A question and its answer are inserted together and share a timestamp, so the database
      // order between the two is arbitrary: put the question first.
      const time = (iso: string) => new Date(iso).getTime();
      rows.sort((a, b) => time(a.created_at) - time(b.created_at) || (a.sender === b.sender ? 0 : a.sender === "user" ? -1 : 1));
      const messages = rows.map<StoredMessage>((r) => ({
        id: r.id,
        from: r.sender === "ai" ? "ai" : "user",
        text: r.body,
        ...(r.file_path ? { fileName: r.file_name ?? "Attached file" } : {}),
      }));
      const filePath = rows.findLast((r) => r.file_path)?.file_path ?? null;
      return { messages, filePath };
    });
  }

  deleteSession(id: string): Promise<Result<void>> {
    return guard(async () => {
      const me = await myId();
      const files = must(
        await db().from("ai_chat_messages").select("file_path").eq("user_id", me).eq("thread_id", id).not("file_path", "is", null),
      ) as { file_path: string }[];
      mustOk(await db().from("ai_chat_messages").delete().eq("user_id", me).eq("thread_id", id));
      // Only paths inside the caller's own chat folder; storage RLS enforces the same.
      const own = files.map((f) => f.file_path).filter((p) => p.startsWith(`${me}/ai/`));
      if (own.length) await db().storage.from(BUCKET).remove(own); // best effort: the server prunes leftovers
    });
  }
}

export const aiChatRepository: AiChatRepository = new RemoteAiChatRepository();
