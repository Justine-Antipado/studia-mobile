// ai-chat-repository.ts — STUDIA AI chat. The reply comes from studia-api (api/ai/chat), which holds
// the AI key, applies a per-user hourly limit and stores the thread in ai_chat_messages. With a class
// it checks that the caller belongs to it and answers from that class's lessons only; without one it
// is a general study assistant. An attached file is uploaded to the caller's own chat folder first.
import { z } from "zod";

import { appError, type Result } from "@/core/data/errors/app-error";
import { ok } from "@/core/data/errors/app-error";
import { callAi } from "@/core/data/supabase/ai-api";
import { db, guard, myId } from "@/core/data/supabase/remote";
import { MAX_CHAT_FILE_BYTES, type ChatAttachment } from "@/features/shared-screens/logic/ai-attachment";

export type ChatReply = { threadId: string; reply: string };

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
  }): Promise<Result<ChatReply>>;
  /** Stores the file where only its owner can read it; returns its path. */
  upload(file: ChatAttachment): Promise<Result<string>>;
  /** Best effort removal of an uploaded file the user no longer wants attached. */
  discard(path: string): Promise<void>;
}

const Reply = z.object({ threadId: z.string(), reply: z.string() });
/** The server may have to read files before answering (its limit is 60 s). */
const CHAT_TIMEOUT_MS = 65_000;
const BUCKET = "submissions";
const EXTENSION: Record<ChatAttachment["mimeType"], string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

class RemoteAiChatRepository implements AiChatRepository {
  async send({ classId, threadId, message, filePath, followUp }: Parameters<AiChatRepository["send"]>[0]) {
    const body = {
      message,
      ...(classId ? { classId } : {}),
      ...(threadId ? { threadId } : {}),
      ...(filePath ? { file: { path: filePath, followUp } } : {}),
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
}

export const aiChatRepository: AiChatRepository = new RemoteAiChatRepository();
