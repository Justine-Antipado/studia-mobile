// page-title.tsx — back arrow + title (+ optional subtitle and trailing action) for sub-pages.
// The onBack handler must come from useSafeBack(logicalParent).
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/shared/components/ui/icon";
import { C } from "@/shared/constants/studia-colors";
import { HIT_SLOP, SPACE, TYPE, BUTTON } from "@/shared/constants/tokens";

export function PageTitle({
  title,
  subtitle,
  eyebrow,
  onBack,
  trailing,
}: {
  title: string;
  /** Small line above the title (the Home greeting). */
  eyebrow?: string;
  subtitle?: string;
  onBack?: () => void;
  trailing?: ReactNode;
}) {
  return (
    <View style={s.row}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={s.back}
        >
          <Icon name="chevron-back" size="lg" color={C.text} />
        </Pressable>
      ) : null}
      <View style={s.text}>
        {eyebrow ? (
          <Text style={TYPE.muted} numberOfLines={1}>
            {eyebrow}
          </Text>
        ) : null}
        <Text style={TYPE.h1} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={TYPE.muted} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.sm + 2 },
  text: { flex: 1, gap: 1 },
  back: {
    width: BUTTON.icon,
    height: BUTTON.icon,
    borderRadius: BUTTON.icon / 2,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
