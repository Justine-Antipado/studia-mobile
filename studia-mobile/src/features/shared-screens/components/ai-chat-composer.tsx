// ai-chat-composer.tsx — suggestion chips + the message input row for the AI assistant screen.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Icon } from "@/shared/components/ui/icon";
import { C } from "@/shared/constants/studia-colors";
import { FONT, RADIUS, SPACE, BUTTON } from "@/shared/constants/tokens";
import { useKeyboardVisible } from "@/shared/hooks/use-keyboard";

export function AiChatComposer({
  suggestions,
  input,
  onChangeInput,
  onSend,
  disabled = false,
}: {
  suggestions: readonly string[];
  input: string;
  onChangeInput: (text: string) => void;
  onSend: (textToSend?: string) => void;
  /** True while a reply is on its way: blocks a second send. */
  disabled?: boolean;
}) {
  // Chips would eat the little room the keyboard leaves, so they hide while typing (E3).
  // The keyboard flag matters on top of `focused`: the field can lose focus while the keyboard is
  // still on screen (tapping the thread, the OS dismiss arrow), and the chips used to pop back in
  // over the keyboard for that moment.
  const [focused, setFocused] = useState(false);
  const keyboardVisible = useKeyboardVisible();
  const showChips = !focused && !keyboardVisible && !input;

  return (
    <View style={s.area}>
      {showChips ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.sugRow}
        keyboardShouldPersistTaps="handled"
        style={s.sugScroll}
      >
        {suggestions.map((sug) => (
          <Pressable
            key={sug}
            onPress={() => !disabled && onSend(sug)}
            style={s.sugChip}
            accessibilityRole="button"
            accessibilityLabel={sug}
          >
            <Text style={s.sugText} numberOfLines={1}>
              {sug}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      ) : null}

      <View style={s.inputRow}>
        <View style={s.inputBox}>
          <TextInput
            value={input}
            onChangeText={onChangeInput}
            placeholder="Message STUDIA AI..."
            placeholderTextColor={C.muted}
            style={s.input}
            multiline
            textAlignVertical="center"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel="Message STUDIA AI"
          />
        </View>
        <Pressable
          onPress={() => !disabled && onSend()}
          disabled={disabled}
          style={[s.sendBtn, (!input.trim() || disabled) && { backgroundColor: C.lavender }]}
          accessibilityRole="button"
          accessibilityLabel="Send"
        >
          <Icon name="send" size="md" color={input.trim() ? C.white : C.primaryDark} />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  area: { gap: SPACE.sm, paddingTop: SPACE.xs + 2 },
  sugScroll: { flexGrow: 0 },
  sugRow: { gap: SPACE.sm, paddingHorizontal: SPACE.xs, paddingRight: SPACE.lg },
  sugChip: {
    backgroundColor: C.lavenderSoft,
    paddingHorizontal: SPACE.md,
    minHeight: 34,
    justifyContent: "center",
    paddingVertical: SPACE.xs + 1,
    borderRadius: RADIUS.pill,
  },
  sugText: { color: C.primaryDark, fontSize: 12, fontFamily: FONT.semibold },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACE.sm },
  inputBox: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: RADIUS.xxl,
    paddingHorizontal: SPACE.lg,
    minHeight: BUTTON.height - 4,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: C.border,
    justifyContent: "center",
  },
  input: {
    fontSize: 14,
    color: C.text,
    fontFamily: FONT.regular,
    paddingVertical: SPACE.sm,
    minHeight: 28,
  },
  sendBtn: {
    width: BUTTON.height - 4,
    height: BUTTON.height - 4,
    borderRadius: (BUTTON.height - 4) / 2,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
