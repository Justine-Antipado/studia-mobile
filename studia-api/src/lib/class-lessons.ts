// Loads the lessons of ONE class for the chat. This runs with the service role, so the access rule is
// enforced here and mirrors RLS (migration 003): the class owner sees every lesson, an enrolled
// student sees the ready ones, everyone else gets nothing.
import type { Db } from "./clients.js";
import { ApiError } from "./http.js";
import type { LessonSource } from "./lesson-context.js";
import { extractOfficeText, extractPdfText } from "./material-text.js";

const MAX_LESSONS = 40;
const MAX_TEXT_PER_LESSON = 120_000;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_OFFICE_BYTES = 30 * 1024 * 1024;
const PARALLEL_READS = 3;
const READ_BUDGET_MS = 12_000; // no new file is opened after this; the answer must still fit in 60 s
const CACHE_ENTRIES = 80;

export type ClassInfo = { id: string; subject_code: string; title: string };

/** A lesson plus, for a YouTube link, its video id (the AI quiz can let Gemini watch it). */
export type ClassLesson = LessonSource & { youtubeId: string | null };

/** The class, only if this user teaches it or is enrolled in it. Throws otherwise. */
export async function requireClass(db: Db, userId: string, classId: string): Promise<{ cls: ClassInfo; isOwner: boolean }> {
  const { data: cls } = await db
    .from("classes")
    .select("id, subject_code, title, instructor_id, deleted_at")
    .eq("id", classId)
    .maybeSingle();
  const denied = () => new ApiError("UNAUTHORIZED", "You cannot ask about this class.");
  if (!cls || cls.deleted_at) throw denied();
  const isOwner = cls.instructor_id === userId;
  if (!isOwner) {
    const { data: enrolled } = await db
      .from("class_enrollments")
      .select("id")
      .eq("class_id", classId)
      .eq("student_id", userId)
      .is("left_at", null)
      .maybeSingle();
    if (!enrolled) throw denied();
  }
  return { cls: { id: cls.id, subject_code: cls.subject_code, title: cls.title }, isOwner };
}

type FileRef = { bucket: string; object_path: string; extension: string; size_bytes: number };
type Row = {
  title: string;
  file: FileRef | null;
  transcript: { body: string; start_sec: number }[];
  summaries: { tldr: string | null; bullets: unknown }[];
  objectives: { body: string; position: number }[];
  video_provider: string | null;
  video_id: string | null;
};

/**
 * `materialIds` narrows the load to those lessons. They are still filtered by `class_id`, so an id from
 * another class is simply not found; it can never pull in another class's material.
 */
export async function loadClassLessons(
  db: Db,
  classId: string | readonly string[],
  isOwner: boolean,
  materialIds?: readonly string[],
): Promise<ClassLesson[]> {
  // Several ids only for the AI quiz, where the caller owns every one of them (checked by the caller).
  const classIds = typeof classId === "string" ? [classId] : [...classId];
  let query = db
    .from("materials")
    .select(
      "title, video_provider, video_id, file:files(bucket, object_path, extension, size_bytes), " +
        "transcript:material_transcript_lines(body, start_sec), " +
        "summaries:material_summaries(tldr, bullets), objectives:material_objectives(body, position)",
    )
    .in("class_id", classIds)
    .is("deleted_at", null);
  if (!isOwner) query = query.eq("processing", "ready");
  if (materialIds?.length) query = query.in("id", [...materialIds]);
  const { data, error } = await query.order("posted_at", { ascending: false }).limit(MAX_LESSONS);
  if (error) throw error;
  // Newest MAX_LESSONS, presented oldest first so "lesson 1" is the first one posted.
  const rows = ((data ?? []) as unknown as Row[]).reverse();

  const lessons: ClassLesson[] = rows.map((r) => {
    const bullets = r.summaries.find((s) => Array.isArray(s.bullets))?.bullets;
    return {
      title: r.title,
      summary: r.summaries.find((s) => s.tldr)?.tldr ?? "",
      bullets: Array.isArray(bullets) ? bullets.filter((b): b is string => typeof b === "string") : [],
      objectives: [...r.objectives].sort((a, b) => a.position - b.position).map((o) => o.body),
      youtubeId: r.video_provider === "youtube" && r.video_id ? r.video_id : null,
      text: [...r.transcript]
        .sort((a, b) => a.start_sec - b.start_sec)
        .map((t) => t.body)
        .join("\n")
        .slice(0, MAX_TEXT_PER_LESSON),
    };
  });

  // A transcript (or pasted notes) wins; otherwise read the lesson file itself.
  const unread = rows.flatMap((r, i) => (!lessons[i]!.text && r.file ? [{ i, file: r.file }] : []));
  const deadline = Date.now() + READ_BUDGET_MS;
  for (let at = 0; at < unread.length; at += PARALLEL_READS) {
    await Promise.all(
      unread.slice(at, at + PARALLEL_READS).map(async ({ i, file }) => {
        // A big file still downloading at the deadline is not waited for (it used to be, and could
        // push the request past the 60 s limit). It keeps going and lands in the cache if it can.
        lessons[i]!.text = Date.now() < deadline ? await withinMs(fileText(db, file, true), deadline - Date.now(), "") : await fileText(db, file, false);
      }),
    );
  }
  return lessons;
}

function withinMs<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), Math.max(0, ms));
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

// Text per stored file, kept while the server instance stays warm. An uploaded file never changes
// (a new upload is a new path), and access is checked above before the cache is ever consulted.
const cache = new Map<string, string>();

async function fileText(db: Db, file: FileRef, mayDownload: boolean): Promise<string> {
  const ext = file.extension.toLowerCase();
  const limit = ext === "pdf" ? MAX_PDF_BYTES : MAX_OFFICE_BYTES;
  if (file.bucket !== "materials" || !["pdf", "docx", "pptx"].includes(ext) || file.size_bytes > limit) return "";
  const cached = cache.get(file.object_path);
  if (cached !== undefined) return cached;
  if (!mayDownload) return "";
  try {
    const { data: blob, error } = await db.storage.from(file.bucket).download(file.object_path);
    if (error || !blob) return ""; // not cached: the next question tries again
    const buffer = await blob.arrayBuffer();
    let text = "";
    try {
      text = ext === "pdf" ? await extractPdfText(buffer) : await extractOfficeText(buffer, ext);
    } catch {
      // damaged or password-protected: cached as empty so it is not downloaded on every question
    }
    text = text.slice(0, MAX_TEXT_PER_LESSON);
    if (cache.size >= CACHE_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(file.object_path, text);
    return text;
  } catch {
    return "";
  }
}
