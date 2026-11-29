// A file the user attached to the chat. The app uploads it to the caller's own folder,
// submissions/<user id>/ai/<generated name> (a request body is capped at 4.5 MB, so it cannot carry
// the file), and sends only that path. This runs with the service role, so the path is checked here:
// nothing outside the caller's own chat folder can be read. Only PDFs and JPEG/PNG images, decided
// by the bytes, never by the name.
import type { Db } from "./clients.js";
import { ApiError } from "./http.js";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const BUCKET = "submissions";
/**
 * Files kept per user: the one being sent plus the latest file of each of the most recent
 * conversations that had one (so a reopened conversation can still ask about it). Everything else
 * in the folder is removed so the chat cannot fill the storage quota.
 */
const KEEP_FILES = 15;

export type Attachment = { mimeType: "application/pdf" | "image/jpeg" | "image/png"; data: string };

export function isOwnChatPath(userId: string, path: string): boolean {
  const prefix = `${userId}/ai/`;
  return path.startsWith(prefix) && /^[A-Za-z0-9]{1,40}\.(pdf|jpg|jpeg|png)$/.test(path.slice(prefix.length));
}

export function sniffType(bytes: Uint8Array): Attachment["mimeType"] | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf"; // %PDF-
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  return null;
}

export async function loadAttachment(db: Db, userId: string, path: string): Promise<Attachment> {
  if (!isOwnChatPath(userId, path)) throw new ApiError("UNAUTHORIZED", "You cannot open that file.");
  const { data: blob, error } = await db.storage.from(BUCKET).download(path);
  if (error || !blob) throw new ApiError("CONFLICT", "That file is no longer available. Remove it and attach it again.");
  if (blob.size > MAX_ATTACHMENT_BYTES) throw new ApiError("CONFLICT", "That file is larger than 10 MB.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const mimeType = sniffType(bytes);
  if (!mimeType) throw new ApiError("CONFLICT", "Only PDF files and JPEG or PNG images can be attached.");
  await prune(db, userId, path);
  return { mimeType, data: Buffer.from(bytes).toString("base64") };
}

/** Best effort: a failed clean-up must never fail the answer. */
async function prune(db: Db, userId: string, current: string): Promise<void> {
  try {
    const folder = `${userId}/ai`;
    const refs = await db
      .from("ai_chat_messages")
      .select("thread_id, file_path")
      .eq("user_id", userId)
      .not("file_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(500);
    if (refs.error) return; // without the references, removing anything could break a saved conversation
    const keep = new Set([current]);
    const threads = new Set<string>();
    for (const r of refs.data ?? []) {
      if (keep.size >= KEEP_FILES) break;
      if (threads.has(r.thread_id)) continue; // only the latest file of a conversation is asked about again
      threads.add(r.thread_id);
      keep.add(r.file_path as string);
    }
    const { data } = await db.storage.from(BUCKET).list(folder, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
    const old = (data ?? []).map((f) => `${folder}/${f.name}`).filter((p) => !keep.has(p));
    if (old.length) await db.storage.from(BUCKET).remove(old);
  } catch {
    // the next upload tries again
  }
}
