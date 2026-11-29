// studia-colors.ts — the app palette. Spacing, radius, type and shadow live in tokens.ts.
// Screens import `C` for raw colors and `TONES[tone]` for the fg/strong/bg/border set of a
// semantic tone; never hard-code a hex value in a screen.

export const C = {
  primaryDark: "#2E1F7A",
  primary: "#6247DB",
  lavender: "#DCD5FB",
  lavenderSoft: "#F0EDFE",
  white: "#FFFFFF",
  /** App canvas: a cool off-white so white cards lift off it without heavy shadows. */
  surface: "#F6F6FB",
  /** Hairline around cards and inputs. */
  border: "#E6E5F0",
  /** Softer than border: dividers inside a card. */
  hairline: "#EFEEF6",
  muted: "#6A6F8C",
  text: "#161A33",
  green: "#12A87A",
  greenTint: "#E2F7EF",
  red: "#EE4B5E",
  orange: "#F58B2A",
  blue: "#3D7CF5",
  gold: "#F5A515",
  // Solid tints. Use these instead of `${color}14` alpha hex: on Android a
  // translucent background + elevation renders a visible shadow rectangle
  // inside the card (the "box inside box" in the To Grade / Needs Grading cards).
  orangeTint: "#FFF0E0",
  redTint: "#FDE8EB",
  blueTint: "#E7EFFF",
  goldTint: "#FFF3D6",
  /** Pressed state of a destructive button. */
  redPressed: "#C93447",
} as const;

/** Gradients (expo-linear-gradient `colors`). One place so the header, hero cards and buttons match. */
export const GRADIENT = {
  /** Header, profile card, hero banners. */
  hero: [C.primaryDark, "#4B33C4", C.primary],
  /** Primary buttons. */
  button: ["#6D52EA", C.primary],
} as const;

/**
 * Translucent whites for content that sits on the purple header / hero gradient, and the scrim
 * behind a modal. These were repeated as raw rgba() literals in eight files.
 */
export const OVERLAY = {
  /** Chips and tiles on the header. */
  soft: "rgba(255,255,255,0.16)",
  /** Inputs and cards on the hero gradient. */
  medium: "rgba(255,255,255,0.12)",
  /** Dividers on the header. */
  divider: "rgba(255,255,255,0.3)",
  /** Borders of overlay cards. */
  border: "rgba(255,255,255,0.25)",
  borderSoft: "rgba(255,255,255,0.18)",
  /** Icon tiles on a video / dark cover. */
  tile: "rgba(255,255,255,0.15)",
  /** Dim layer behind a dialog or bottom sheet (C.text at low alpha). */
  scrim: "rgba(22,26,51,0.45)",
  scrimStrong: "rgba(22,26,51,0.55)",
  /** Translucent white text on the hero gradient. */
  textSoft: "rgba(255,255,255,0.82)",
  /** Glow behind the mascot on the welcome screen. */
  glow: "rgba(255,255,255,0.28)",
  /** Divider line on the welcome screen. */
  dividerStrong: "rgba(255,255,255,0.45)",
} as const;

/**
 * Color coding (keep consistent across the app):
 *  primary = default / navigation     orange = needs your action
 *  green   = done / good result        red    = problem / low score
 *  blue    = create / info             gold   = AI / highlight
 */
export type Tone = "primary" | "orange" | "green" | "red" | "blue" | "gold";

export const TONES: Record<
  Tone,
  { fg: string; strong: string; bg: string; border: string }
> = {
  primary: {
    fg: C.primary,
    strong: C.primaryDark,
    bg: C.lavenderSoft,
    border: C.lavender,
  },
  orange: {
    fg: C.orange,
    strong: "#B45309",
    bg: C.orangeTint,
    border: "#FADFC0",
  },
  green: { fg: C.green, strong: "#0B7A58", bg: C.greenTint, border: "#BDEBDA" },
  red: { fg: C.red, strong: "#B42336", bg: C.redTint, border: "#F7C3CA" },
  blue: { fg: C.blue, strong: "#1D4ED8", bg: C.blueTint, border: "#C4D7FB" },
  gold: { fg: C.gold, strong: "#92400E", bg: C.goldTint, border: "#F8DFA3" },
};

/** Splash screen gradient: purple (top) -> white (bottom) */
export const SPLASH_GRADIENT = {
  colors: [
    "rgba(76, 52, 190, 0.88)",
    "rgba(98, 75, 215, 0.92)",
    "rgba(236, 232, 252, 0.97)",
    "#F5F3FF",
  ],
  locations: [0, 0.5, 0.8, 1],
} as const;
