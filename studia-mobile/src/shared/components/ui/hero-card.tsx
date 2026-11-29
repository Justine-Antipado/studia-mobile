// hero-card.tsx — the gradient banner for a screen's headline content (profile, assessments
// summary, course header). One component so every "hero" has the same radius, gradient and glow.
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { GRADIENT, OVERLAY } from "@/shared/constants/studia-colors";
import { RADIUS, SHADOW, SPACE } from "@/shared/constants/tokens";

export function HeroCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <LinearGradient
      colors={GRADIENT.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[s.card, style]}
    >
      <View pointerEvents="none" style={s.glowBig} />
      <View pointerEvents="none" style={s.glowSmall} />
      {children}
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: RADIUS.xxl,
    padding: SPACE.lg + 2,
    gap: SPACE.sm + 2,
    overflow: "hidden",
    ...SHADOW.raised,
  },
  glowBig: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: OVERLAY.medium,
    top: -70,
    right: -40,
  },
  glowSmall: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: OVERLAY.tile,
    bottom: -34,
    right: 60,
  },
});
