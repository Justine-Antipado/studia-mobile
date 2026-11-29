// ai-assistant-screen.tsx — the AI tab. One implementation, role-aware via `role`.
// The dropdown picks what the chat is about: no class (general study chat) or one class, which the
// server answers from that class's lessons only. A PDF or image can be attached either way.
// Replies come from studia-api (ai-chat-repository); the AI key never ships in the app.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { useUser } from "@/core/data/storage/session-store";
import type { Role } from "@/core/types/role";
import { AiChatComposer } from "@/features/shared-screens/components/ai-chat-composer";
import { AiChatThread } from "@/features/shared-screens/components/ai-chat-thread";
import { pickChatAttachment } from "@/features/shared-screens/logic/ai-attachment";
import { useAiChat } from "@/features/shared-screens/logic/ai-chat-store";
import { CustomDropdown, type DropdownOption } from "@/shared/components/ui/dropdown";
import { Icon } from "@/shared/components/ui/icon";
import { Screen } from "@/shared/components/ui/screen";
import { useToast } from "@/shared/components/ui/toast";
import { C } from "@/shared/constants/studia-colors";
import { SPACE, TYPE } from "@/shared/constants/tokens";

const GENERAL = "~general";

export function AiAssistantScreen({
  role,
  classes,
}: {
  role: Role;
  /** Undefined while loading: the general chat works without it. */
  classes: DropdownOption<string>[] | undefined;
}) {
  const owner = useUser()?.email ?? "";
  const [selected, setSelected] = useState<string>(GENERAL);
  // A class that is gone (left, archived) falls back to general; a list that is still loading does not.
  const gone = !!classes && !classes.some((c) => c.value === selected);
  const classId = selected === GENERAL || gone ? null : selected;
  const options = useMemo<DropdownOption<string>[]>(
    () => [{ value: GENERAL, label: "No class (general)" }, ...(classes ?? [])],
    [classes],
  );

  const { messages, sending, file, send: sendMessage, attach, removeFile } = useAiChat(owner, classId);
  const [input, setInput] = useState("");
  const listRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const toast = useToast();

  // Keyboard avoidance now comes from Screen (KeyboardAvoidingView, "padding" on both platforms):
  // the old manual measureInWindow/screenY padding double-counted or read 0 under Android
  // edge-to-edge. Here we only keep the newest message in view when the keyboard opens.
  useEffect(() => {
    const evt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const show = Keyboard.addListener(evt, () => {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    });
    return () => show.remove();
  }, []);

  useEffect(() => {
    const id = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(id);
  }, [messages.length]);

  const send = useCallback(() => {
    if (sending) return;
    setInput("");
    void sendMessage(input);
  }, [input, sending, sendMessage]);

  const pickFile = useCallback(async () => {
    const { attachment, error } = await pickChatAttachment();
    if (error) toast.show(error, { tone: "red" });
    if (attachment) attach(attachment);
  }, [attach, toast]);

  return (
    <Screen role={role} scroll={false} tabScreen contentStyle={s.fixed} scope={`${role}/ai`}>
      <View style={s.flex}>
        <View style={s.header}>
          <View style={s.avatar}>
            <Icon name="sparkles" size="md" color={C.white} />
          </View>
          <Text style={TYPE.h2}>STUDIA AI</Text>
        </View>
        <View style={s.picker}>
          {/* The full-width "field" box, so its length does not change with the chosen name. */}
          <CustomDropdown
            sheetTitle="Choose a class"
            options={options}
            value={classId ?? GENERAL}
            onChange={setSelected}
          />
        </View>

        <AiChatThread messages={messages} listRef={listRef} />
        <AiChatComposer
          input={input}
          onChangeInput={setInput}
          onSend={send}
          file={file}
          onAttach={pickFile}
          onRemoveFile={removeFile}
          disabled={sending}
        />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  fixed: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
  header: { flexDirection: "row", alignItems: "center", gap: SPACE.md, paddingBottom: SPACE.sm + 2 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  picker: { paddingBottom: SPACE.xs },
});
