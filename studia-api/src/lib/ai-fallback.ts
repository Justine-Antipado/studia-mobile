// Tries the AI request on one model after another. Free tiers count each model's quota separately and
// are often overloaded, so "limit reached" (429) or "busy" (503) on one model says little about the
// next. An optional second provider covers the case where the whole first one is down.
//   AI_MODEL            optional. One model, or several separated by commas, tried first.
//   AI_BACKUP_API_KEY   optional. A key for a second OpenAI-compatible provider, tried last.
//   AI_BACKUP_BASE_URL  default: Groq.
//   AI_BACKUP_MODEL     default below.
// Pure apart from the `send` it is given, so it can be tested.
import { ApiError } from "./http.js";

export const GEMINI_HOST = "generativelanguage.googleapis.com";
const GEMINI_BASE = `https://${GEMINI_HOST}/v1beta/openai`;
// Flash-Lite first: its free daily allowance is far larger than the full Flash models'.
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"];
const BACKUP_BASE = "https://api.groq.com/openai/v1";
const BACKUP_MODEL = "openai/gpt-oss-120b";

const BUDGET_MS = 45_000; // the AI function is capped at 60 s (vercel.json)
const ATTEMPT_MS = 25_000;
const MIN_ATTEMPT_MS = 5_000; // not worth starting a request with less time than this
const RETRY_DELAY_MS = 500;

export type Target = { base: string; key: string; model: string };

type Env = Record<string, string | undefined>;

export function targets(env: Env = process.env): Target[] {
  const out: Target[] = [];
  const key = env.AI_API_KEY;
  if (key) {
    const base = (env.AI_BASE_URL || GEMINI_BASE).replace(/\/+$/, "");
    const chosen = (env.AI_MODEL ?? "").split(",").map((m) => m.trim()).filter(Boolean);
    // The built-in list is Gemini's; another provider only gets the models named for it.
    const models = new Set([...chosen, ...(base.includes(GEMINI_HOST) ? GEMINI_MODELS : [])]);
    for (const model of models) out.push({ base, key, model });
  }
  if (env.AI_BACKUP_API_KEY) {
    out.push({
      base: (env.AI_BACKUP_BASE_URL || BACKUP_BASE).replace(/\/+$/, ""),
      key: env.AI_BACKUP_API_KEY,
      model: env.AI_BACKUP_MODEL || BACKUP_MODEL,
    });
  }
  return out;
}

const BUSY = "The AI assistant is busy right now. Please try again in a moment.";
const LIMIT = "The AI service has reached its free limit for now. Please try again later.";
export const SLOW = "The AI took too long to answer. Please try again, or ask for less (fewer questions or a shorter file).";

export const unavailable = (message = BUSY) => new ApiError("AI_UNAVAILABLE", message);

/**
 * Sends to each target until one answers with text. `read` returns null for an empty answer, which
 * moves on like any other failure. A lone target is tried twice.
 */
export async function firstAnswer<T>(
  list: Target[],
  send: (target: Target, signal: AbortSignal) => Promise<Response>,
  read: (data: unknown) => T | null,
  /** rejected: what to say when every model refused the request itself (400). */
  opts: { attemptMs?: number; budgetMs?: number; rejected?: string } = {},
): Promise<T> {
  if (list.length === 0) throw unavailable("The AI assistant is not set up on the server yet.");
  const queue = list.length === 1 ? [list[0]!, list[0]!] : list;
  const deadline = Date.now() + (opts.budgetMs ?? BUDGET_MS);
  const statuses: number[] = []; // 0 = no response or an empty one

  for (const [i, target] of queue.entries()) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_ATTEMPT_MS) break;
    if (i > 0 && target === queue[i - 1]) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(opts.attemptMs ?? ATTEMPT_MS, remaining));
    let status = 0;
    try {
      const res = await send(target, ctrl.signal);
      if (res.ok) {
        const answer = read(await res.json());
        if (answer !== null) return answer;
      } else {
        status = res.status;
      }
    } catch {
      // timed out, network error or unreadable body
    } finally {
      clearTimeout(timer);
    }
    statuses.push(status);
    console.error("[ai] attempt failed", target.model, status); // never log prompts or answers
  }

  if (statuses.length === 0) throw unavailable(SLOW); // no time was left to even start
  if (opts.rejected && statuses.every((s) => s === 400)) throw unavailable(opts.rejected);
  throw unavailable(statuses.every((s) => s === 429) ? LIMIT : BUSY);
}
