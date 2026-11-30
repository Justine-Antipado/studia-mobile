import assert from "node:assert/strict";
import { test } from "node:test";
import { firstAnswer, targets, type Target } from "./ai-fallback.js";

const list: Target[] = ["a", "b", "c"].map((model) => ({ base: "x", key: "k", model }));
const read = (d: unknown) => (d as { text?: string }).text || null;
const reply = (status: number, text = "") => new Response(JSON.stringify({ text }), { status });

test("the chosen model comes first, then Gemini's others, then the backup", () => {
  const t = targets({ AI_API_KEY: "k", AI_MODEL: "gemini-3.6-flash", AI_BACKUP_API_KEY: "b" });
  assert.equal(t[0]!.model, "gemini-3.6-flash");
  assert.equal(new Set(t.map((x) => x.model)).size, t.length);
  assert.equal(t.at(-1)!.key, "b");
});

test("another provider gets only the models named for it", () => {
  const t = targets({ AI_API_KEY: "k", AI_BASE_URL: "https://other.example/v1", AI_MODEL: "one, two" });
  assert.deepEqual(t.map((x) => x.model), ["one", "two"]);
});

test("moves on past a limit and an empty answer", async () => {
  const replies: Record<string, Response> = { a: reply(429), b: reply(200), c: reply(200, "hi") };
  assert.equal(await firstAnswer(list, async (t) => replies[t.model]!, read), "hi");
});

test("moves on when a model does not answer in time", async () => {
  const send = (t: Target, signal: AbortSignal) =>
    t.model === "a"
      ? new Promise<Response>((_, no) => signal.addEventListener("abort", () => no(new Error("aborted"))))
      : Promise.resolve(reply(200, t.model));
  assert.equal(await firstAnswer(list, send, read, { attemptMs: 10 }), "b");
});

test("says the limit is reached only when every model said so", async () => {
  await assert.rejects(firstAnswer(list, async () => reply(429), read), /free limit/);
  await assert.rejects(firstAnswer(list, async (t) => reply(t.model === "a" ? 429 : 503), read), /busy/);
});

test("a lone model is tried twice", async () => {
  let calls = 0;
  const send = async () => (++calls === 1 ? reply(503) : reply(200, "ok"));
  assert.equal(await firstAnswer([list[0]!], send, read), "ok");
});
