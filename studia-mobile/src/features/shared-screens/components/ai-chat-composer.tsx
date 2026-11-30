// ai-chat-composer.tsx — the attached file (if any) and the message input row of the AI assistant.
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { ChatAttachment } from "@/features/shared-screens/logic/ai-attachment";
import { AttachmentRow } from "@/shared/components/ui/attachment-row";
import { Icon } from "@/shared/components/ui/icon";
import { C } from "@/shared/constants/studia-colors";
import { FONT, RADIUS, SPACE, BUTTON } from "@/shared/constants/tokens";

export function AiChatComposer({
  input,
  onChangeInput,
  onSend,
  file,
  onAttach,
  onRemoveFile,
  disabled = false,
}: {
  input: string;
  onChangeInput: (text: string) => void;
  onSend: () => void;
  file: ChatAttachment | null;
  onAttach: () => void;
  onRemoveFile: () => void;
  /** True while a reply is on its way: blocks a second send and changing the file. */
  disabled?: boolean;
}) {
  // A file can be sent with nothing typed.
  const canSend = !disabled && (!!input.trim() || !!file);

  return (
    <View style={s.area}>
      {file ? (
        <View style={s.file}>
          <AttachmentRow attachment={file} onRemove={onRemoveFile} />
        </View>
      ) : null}

      <View style={s.inputRow}>
        <Pressable
          onPress={() => !disabled && onAttach()}
          disabled={disabled}
          style={s.attachBtn}
          accessibilityRole="button"
          accessibilityLabel="Attach a PDF or image"
        >
          <Icon name="attach" size="lg" color={disabled ? C.muted : C.primaryDark} />
        </Pressable>
        <View style={s.inputBox}>
          <TextInput
            value={input}
            onChangeText={onChangeInput}
            placeholder="Message STUDIA AI..."
            placeholderTextColor={C.muted}
            style={s.input}
            multiline
            textAlignVertical="center"
            accessibilityLabel="Message STUDIA AI"
          />
        </View>
        <Pressable
          onPress={() => canSend && onSend()}
          disabled={!canSend}
          style={[s.sendBtn, !canSend && { backgroundColor: C.lavender }]}
          accessibilityRole="button"
          accessibilityLabel="Send"
        >
          <Icon name="send" size="md" color={canSend ? C.white : C.primaryDark} />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  area: { gap: SPACE.sm, paddingTop: SPACE.xs + 2 },
  file: {
    backgroundColor: C.white,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.xs,
  },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACE.sm },
  attachBtn: {
    width: BUTTON.height - 4,
    height: BUTTON.height - 4,
    borderRadius: (BUTTON.height - 4) / 2,
    backgroundColor: C.lavenderSoft,
    alignItems: "center",
    justifyContent: "center",
  },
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
