// Gemini's native generateContent API. Needed for what the OpenAI-compatible endpoint cannot carry:
// a PDF or image (inline base64, also used for files attached to the chat) or a YouTube video by URL (Gemini watches and listens to it, so videos
// without captions work too). Only the Gemini models of ai-fallback.ts are tried.
import { GEMINI_HOST, firstAnswer, targets, unavailable } from "./ai-fallback.js";
import type { Completion } from "./ai.js";

const UNREADABLE = "The AI could not read this file or video. A private or very long video may not work.";

export type NativePart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }
  | { fileData: { fileUri: string } };

export async function completeNative(opts: {
  system: string;
  parts: NativePart[];
  /** Earlier turns of a conversation, oldest first. */
  history?: { role: "user" | "assistant" | "system"; content: string }[];
  /** Default true (the summariser parses the answer). False for a chat reply in plain text. */
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  /** Time left for every attempt together. Default: ai-fallback's budget. */
  budgetMs?: number;
  lowMediaResolution?: boolean;
}): Promise<Completion> {
  const all = targets();
  const gemini = all.filter((t) => t.base.includes(GEMINI_HOST));
  if (all.length > 0 && gemini.length === 0) {
    throw unavailable("Reading videos and files needs the Gemini provider (AI_BASE_URL).");
  }

  const started = Date.now();
  return firstAnswer(
    gemini,
    ({ key, model }, signal) =>
      fetch(`https://${GEMINI_HOST}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: [
            ...(opts.history ?? []).map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
            { role: "user", parts: opts.parts },
          ],
          generationConfig: {
            ...(opts.json === false ? {} : { responseMimeType: "application/json" }),
            maxOutputTokens: opts.maxTokens ?? 2500,
            temperature: opts.temperature ?? 0.3,
            ...(opts.lowMediaResolution ? { mediaResolution: "MEDIA_RESOLUTION_LOW" } : {}),
          },
        }),
        signal,
      }),
    (body) => {
      const data = body as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      } | null;
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
      if (!text) return null;
      return {
        text,
        tokensIn: data?.usageMetadata?.promptTokenCount ?? null,
        tokensOut: data?.usageMetadata?.candidatesTokenCount ?? null,
        latencyMs: Date.now() - started,
      };
    },
    // A long video can take most of the time budget by itself.
    { attemptMs: opts.timeoutMs ?? 30_000, budgetMs: opts.budgetMs, rejected: UNREADABLE },
  );
}
