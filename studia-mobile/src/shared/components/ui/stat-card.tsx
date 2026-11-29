// stat-card.tsx — one metric in a row of cards (analytics, home stats, assignment submission counts).
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useResponsive } from "@/shared/hooks/use-responsive";
import { C, TONES, type Tone } from "@/shared/constants/studia-colors";
import { FONT, RADIUS, SHADOW, SPACE, TYPE } from "@/shared/constants/tokens";

export const StatCard = memo(function StatCard({
  label,
  value,
  tone,
  onPress,
}: {
  label: string;
  value: string | number;
  /** Tinted variant — use orange for "needs your action", red for problems. */
  tone?: Tone;
  onPress?: () => void;
}) {
  const c = tone ? TONES[tone] : null;
  const { isCompact } = useResponsive();
  const body = (
    <>
      <View style={[s.dot, { backgroundColor: c ? c.fg : C.primary }]} />
      <Text style={[s.value, c ? { color: c.strong } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text
        style={[TYPE.muted, s.label, isCompact && s.labelCompact, c ? { color: c.strong } : null]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {label}
      </Text>
    </>
  );

  if (!onPress) return <View style={[s.card, isCompact && s.cardCompact, c ? { backgroundColor: c.bg, borderColor: c.border } : null]}>{body}</View>;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [
        s.card,
        isCompact && s.cardCompact,
        c ? { backgroundColor: c.bg, borderColor: c.border } : null,
        pressed && s.pressed,
      ]}
    >
      {body}
    </Pressable>
  );
});

const s = StyleSheet.create({
  card: {
    flex: 1,
    // Low enough that three fit side by side on a 320dp screen; the rows that hold them also
    // wrap, so a large font scale pushes them onto a second line rather than off the edge.
    minWidth: 84,
    backgroundColor: C.white,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.hairline,
    paddingVertical: SPACE.md + 2,
    paddingHorizontal: SPACE.md,
    gap: 2,
    ...SHADOW.card,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: SPACE.xs },
  label: { fontFamily: FONT.semibold },
  // 320dp phones: three cards share ~76dp each, so the padding and label shrink a little.
  cardCompact: { paddingHorizontal: SPACE.sm + 2 },
  labelCompact: { fontSize: 11.5 },
  value: { color: C.text, fontSize: 28, lineHeight: 36, fontFamily: FONT.bold, letterSpacing: -0.5 },
  pressed: { transform: [{ scale: 0.98 }] },
});
