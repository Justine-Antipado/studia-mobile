// class-multi-picker.tsx — "Post to": one field that opens a checklist of the instructor's classes,
// so the form stays the same height with 3 classes or 30. The first selected class is the main one.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton, BottomSheet, Icon, ListRow, type DropdownOption } from "@/shared/components/ui";
import { C } from "@/shared/constants/studia-colors";
import { FONT, MIN_TOUCH, RADIUS, SPACE, TYPE } from "@/shared/constants/tokens";

export function ClassMultiPicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly DropdownOption<string>[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  const summary = selected.join(", ");

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <View style={s.wrap}>
      <Text style={TYPE.label}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary || "no class selected"}. Tap to change`}
        style={s.box}
      >
        <Text style={[s.value, !summary && s.placeholder]} numberOfLines={2}>
          {summary || "Choose one or more classes"}
        </Text>
        <Icon name="chevron-down" size="sm" color={C.muted} />
      </Pressable>
      <Text style={TYPE.caption}>Each class gets its own copy, with its own submissions and grades.</Text>

      <BottomSheet visible={open} title={label} onClose={() => setOpen(false)}>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <ListRow
              key={o.value}
              flat
              chevron={false}
              icon={on ? "checkbox" : "square-outline"}
              iconBg={on ? C.lavenderSoft : undefined}
              title={o.label}
              subtitle={o.description}
              onPress={() => toggle(o.value)}
            />
          );
        })}
        <ActionButton label="Done" icon="checkmark" onPress={() => setOpen(false)} />
      </BottomSheet>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: SPACE.xs },
  box: {
    minHeight: MIN_TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.white,
  },
  value: { flex: 1, color: C.text, fontSize: 14, fontFamily: FONT.regular },
  placeholder: { color: C.muted },
});
