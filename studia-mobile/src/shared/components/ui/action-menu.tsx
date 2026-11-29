// action-menu.tsx — the "⋮" button for a detail page's secondary actions (Edit, Delete, …).
// Opens a BottomSheet of rows; a row marked `danger` is tinted red. Put it in PageTitle's
// `trailing` slot. The caller owns what each action does (including confirm dialogs).
import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";

import { BottomSheet } from "@/shared/components/ui/bottom-sheet";
import { Icon, type IconName } from "@/shared/components/ui/icon";
import { ListRow } from "@/shared/components/ui/list-row";
import { C } from "@/shared/constants/studia-colors";
import { HIT_SLOP, BUTTON } from "@/shared/constants/tokens";

export type ActionMenuItem = {
  label: string;
  icon: IconName;
  onPress: () => void;
  danger?: boolean;
};

export function ActionMenu({ items, title = "Actions" }: { items: readonly ActionMenuItem[]; title?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel="More actions"
        style={s.trigger}
      >
        <Icon name="ellipsis-vertical" size="md" color={C.primaryDark} />
      </Pressable>

      <BottomSheet visible={open} title={title} onClose={() => setOpen(false)}>
        {items.map((item) => (
          <ListRow
            key={item.label}
            flat
            chevron={false}
            icon={item.icon}
            iconColor={item.danger ? C.red : undefined}
            title={item.label}
            onPress={() => {
              setOpen(false);
              item.onPress();
            }}
          />
        ))}
      </BottomSheet>
    </>
  );
}

const s = StyleSheet.create({
  trigger: {
    width: BUTTON.icon,
    height: BUTTON.icon,
    borderRadius: BUTTON.icon / 2,
    backgroundColor: C.lavenderSoft,
    alignItems: "center",
    justifyContent: "center",
  },
});
