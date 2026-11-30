// AI provider client. Speaks the OpenAI-compatible chat-completions protocol, which the free tiers of
// Google Gemini, Groq and OpenRouter all offer, so switching provider is an env change only:
//   AI_API_KEY    required. Created in the provider's console (free tier). Server-side ONLY.
//   AI_BASE_URL   default: Gemini's OpenAI-compatible endpoint.
// Which models are tried, and the optional backup provider, are in ai-fallback.ts.
// Keys never reach the mobile app: the app calls studia-api, which calls the provider.
import { firstAnswer, targets } from "./ai-fallback.js";

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };
export type Completion = { text: string; tokensIn: number | null; tokensOut: number | null; latencyMs: number };

export async function complete(opts: {
  messages: ChatMsg[];
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}): Promise<Completion> {
  const started = Date.now();
  return firstAnswer(
    targets(),
    ({ base, key, model }, signal) =>
      fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: opts.messages,
          temperature: opts.temperature ?? 0.4,
          max_tokens: opts.maxTokens ?? 1024,
          ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        }),
        signal,
      }),
    (body) => {
      const data = body as {
        choices?: { message?: { content?: string | null } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      } | null;
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) return null;
      return {
        text,
        tokensIn: data?.usage?.prompt_tokens ?? null,
        tokensOut: data?.usage?.completion_tokens ?? null,
        latencyMs: Date.now() - started,
      };
    },
  );
}

/** Parses a JSON answer even if the model wrapped it in a code fence or added a sentence around it. */
export function parseJson(text: string): unknown {
  const fenced = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(fenced);
  } catch {
    const start = fenced.indexOf("{");
    const end = fenced.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(fenced.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    return null;
  }
}
