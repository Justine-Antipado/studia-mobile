// Turns one class's lessons into the text the chat model is allowed to answer from.
// Pure (no database, no network) so it can be tested.
//
// A class can hold far more text than one request should carry. Every lesson always gets its overview
// (title, summary, objectives), so the model knows what the class covers; the rest of the budget goes
// to the parts of the lesson text that match the question. With nothing to match ("summarise the
// lessons") each lesson contributes its opening parts in turn, so one long file cannot crowd out the
// others.

export type LessonSource = {
  title: string;
  summary: string;
  bullets: string[];
  objectives: string[];
  /** Transcript, or the text read from the lesson file. Empty when there is none. */
  text: string;
};

export const CONTEXT_BUDGET = 60_000;
const CHUNK = 1_500;
const OVERVIEW_CAP = 1_200;

/** Common words that would match every lesson (English and Filipino). */
const STOP = new Set(
  ("about after also and are ano ang ako bakit because been before between can could dito does each explain from give have help " +
    "how into ito kayo lang lesson lessons lesson's mga more nang nga our paano please should some sya siya tell than that the " +
    "their them then there these they this those through tungkol under very was way were what when where which while who why " +
    "will with would yung your class topic topics")
    .split(" "),
);

export function keywords(query: string): string[] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return [...new Set(words.filter((w) => !STOP.has(w)))].slice(0, 24);
}

/** Splits at a line break or space near the size limit, so words are not cut in half. */
export function chunkText(text: string, size = CHUNK): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf("\n", size);
    if (cut < size / 2) cut = rest.lastIndexOf(" ", size);
    if (cut < size / 2) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

const score = (text: string, words: string[]) => {
  const lower = text.toLowerCase();
  return words.reduce((n, w) => n + (lower.includes(w) ? 1 : 0), 0);
};

function overview(l: LessonSource): string {
  const parts = [
    l.summary ? `Summary: ${l.summary}` : "",
    l.bullets.length ? `Key points:\n${l.bullets.map((b) => `- ${b}`).join("\n")}` : "",
    l.objectives.length ? `Objectives:\n${l.objectives.map((o) => `- ${o}`).join("\n")}` : "",
  ];
  return parts.filter(Boolean).join("\n").slice(0, OVERVIEW_CAP);
}

// Lesson text is quoted to the model between tags, so it must not be able to close them.
const clean = (s: string) => s.replace(/<\/?\s*lessons?\b[^>]*>/gi, " ");

export function buildLessonContext(lessons: LessonSource[], query: string, budget = CONTEXT_BUDGET): string {
  const words = keywords(query);
  const heads = lessons.map((l) => overview(l));
  let left = budget - lessons.reduce((n, l, i) => n + l.title.length + heads[i]!.length, 0);

  const chunks = lessons.flatMap((l, lesson) => {
    const inTitle = score(l.title, words);
    return chunkText(l.text).map((body, index) => {
      const hit = score(body, words);
      return { lesson, index, body, rank: hit * 2 + inTitle };
    });
  });
  chunks.sort((a, b) => b.rank - a.rank || a.index - b.index || a.lesson - b.lesson);

  const picked = new Map<number, { index: number; body: string }[]>();
  for (const c of chunks) {
    if (c.body.length > left) continue;
    left -= c.body.length;
    picked.set(c.lesson, [...(picked.get(c.lesson) ?? []), c]);
  }

  return lessons
    .map((l, i) => {
      const parts = (picked.get(i) ?? []).sort((a, b) => a.index - b.index);
      const total = chunkText(l.text).length;
      const content = parts
        .map((p, n) => (n > 0 && p.index !== parts[n - 1]!.index + 1 ? `[...]\n${p.body}` : p.body))
        .join("\n");
      const note =
        !heads[i] && !l.text
          ? "(Only the title of this lesson is available. Its content cannot be read.)"
          : parts.length < total
            ? "(Only part of this lesson's text is shown here.)"
            : "";
      const body = [heads[i], content ? `Content:\n${content}` : "", note].filter(Boolean).join("\n");
      return `<lesson number="${i + 1}" title="${clean(l.title).replace(/"/g, "'")}">\n${clean(body)}\n</lesson>`;
    })
    .join("\n\n");
}
