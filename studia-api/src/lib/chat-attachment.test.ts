import assert from "node:assert/strict";
import { test } from "node:test";
import { isOwnChatPath, sniffType } from "./chat-attachment.js";

const me = "11111111-1111-1111-1111-111111111111";

test("only files in the caller's own chat folder are accepted", () => {
  assert.equal(isOwnChatPath(me, `${me}/ai/abc123.pdf`), true);
  assert.equal(isOwnChatPath(me, `22222222-2222-2222-2222-222222222222/ai/abc123.pdf`), false);
  assert.equal(isOwnChatPath(me, `${me}/abc123.pdf`), false); // a submission, not a chat upload
  assert.equal(isOwnChatPath(me, `${me}/ai/../../x/ai/abc.pdf`), false);
  assert.equal(isOwnChatPath(me, `${me}/ai/abc.docx`), false);
});

test("the type comes from the bytes", () => {
  const of = (...b: number[]) => sniffType(new Uint8Array(b));
  assert.equal(of(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31), "application/pdf");
  assert.equal(of(0xff, 0xd8, 0xff, 0xe0), "image/jpeg");
  assert.equal(of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "image/png");
  assert.equal(of(0x50, 0x4b, 0x03, 0x04), null); // a zip / docx renamed to .pdf
  assert.equal(of(), null);
});
