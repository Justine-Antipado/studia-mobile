// tokens.ts — single source of truth for spacing, radius, typography, shadow, motion.
// Colors live in studia-colors.ts (C / TONES). Never hard-code these values in screens.
import { StyleSheet } from "react-native";

import { C } from "@/shared/constants/studia-colors";

export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const RADIUS = { sm: 10, md: 14, lg: 16, xl: 20, xxl: 26, pill: 999 } as const;

export const FONT = {
  regular: "Poppins_400Regular",
  semibold: "Poppins_600SemiBold",
  bold: "Poppins_700Bold",
} as const;

/** Minimum accessible touch target (dp) and the hit slop that gets small icons there. */
export const MIN_TOUCH = 44;
export const HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 } as const;

/**
 * One scale for every button, so nothing is oversized or tiny:
 *   height  - full-width buttons (forms, CTAs): ActionButton "md", AppButton, the Google button
 *   compact - inline pill next to a title or section header: ActionButton "sm" (hitSlop reaches 44dp)
 *   icon    - round icon-only buttons: back, bell, sheet close, row menu, add
 */
export const BUTTON = { height: 52, compact: 38, icon: 40 } as const;

/** Animation durations (ms). Keep in sync with core/config/transitions.ts. */
export const DURATION = { fast: 120, base: 220, slow: 320 } as const;

export const SHADOW = {
  /** Default card lift: wide, soft and low-contrast (pair with the hairline border from Card). */
  card: {
    shadowColor: "#2A1F6B",
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  /** Primary buttons / floating actions: a colored glow instead of a grey drop. */
  raised: {
    shadowColor: C.primary,
    shadowOpacity: 0.32,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  /** Tab bar / sheets (shadow points upward). */
  bar: {
    shadowColor: "#2A1F6B",
    shadowOpacity: 0.1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -6 },
    elevation: 14,
  },
} as const;

/** Text styles. Always pair with numberOfLines / flexShrink so fontScale cannot break layout. */
export const TYPE = StyleSheet.create({
  h1: { fontSize: 22, lineHeight: 30, color: C.text, fontFamily: FONT.bold, letterSpacing: -0.3 },
  h2: { fontSize: 17, lineHeight: 24, color: C.text, fontFamily: FONT.bold, letterSpacing: -0.2 },
  h3: { fontSize: 15, lineHeight: 21, color: C.text, fontFamily: FONT.semibold, letterSpacing: -0.1 },
  body: { fontSize: 14, lineHeight: 21, color: C.text, fontFamily: FONT.regular },
  bodyStrong: { fontSize: 14, lineHeight: 21, color: C.text, fontFamily: FONT.semibold },
  label: { fontSize: 12.5, lineHeight: 18, color: C.text, fontFamily: FONT.semibold },
  muted: { fontSize: 12.5, lineHeight: 18, color: C.muted, fontFamily: FONT.regular },
  caption: { fontSize: 11, lineHeight: 15, color: C.muted, fontFamily: FONT.regular },
  eyebrow: {
    fontSize: 10.5,
    lineHeight: 15,
    color: C.primary,
    fontFamily: FONT.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  button: { fontSize: 15, lineHeight: 20, fontFamily: FONT.semibold },
});
