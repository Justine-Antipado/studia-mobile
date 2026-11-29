// accent.ts — a stable color per class, so a course looks the same on Home, Courses and the
// instructor lists. Derived from the class code; it carries no meaning (unlike a status Tone).
import type { Tone } from "@/shared/constants/studia-colors";

const ACCENTS: readonly Tone[] = ["primary", "blue", "green", "orange", "gold"];

export function accentTone(key: string): Tone {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return ACCENTS[h % ACCENTS.length]!;
}
