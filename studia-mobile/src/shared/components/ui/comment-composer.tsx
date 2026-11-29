// comment-composer.tsx — the one-line "Add a comment" input + send button pinned under the
// comment list, shared by both roles. The caller supplies the validator and the async submit.
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Icon } from "@/shared/components/ui/icon";
import { useToast } from "@/shared/components/ui/toast";
import { C } from "@/shared/constants/studia-colors";
import { BUTTON, FONT, RADIUS, SPACE, TYPE } from "@/shared/constants/tokens";

export type CommentComposerProps = {
  /** Returns an error message, or null when the text is fine. */
  validate: (text: string) => string | null;
  /** Resolves with ok=false and a message when the post failed. */
  onSubmit: (text: string) => Promise<{ ok: true } | { ok: false; error: { message: string } }>;
  loading?: boolean;
};

export function CommentComposer({ validate, onSubmit, loading = false }: CommentComposerProps) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const idle = !text.trim() || loading;

  const post = async () => {
    const validation = validate(text);
    setFieldError(validation);
    if (validation) return;
    const result = await onSubmit(text.trim());
    if (result.ok) setText("");
    else toast.show(result.error.message, { tone: "red" });
  };

  return (
    <View style={s.area}>
      {fieldError ? (
        <Text style={s.error} numberOfLines={2}>
          {fieldError}
        </Text>
      ) : null}
      <View style={s.row}>
        <View style={[s.box, !!fieldError && s.boxError]}>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t);
              setFieldError(null);
            }}
            placeholder="Add a comment..."
            placeholderTextColor={C.muted}
            style={s.input}
            multiline
            maxLength={500}
            textAlignVertical="center"
            accessibilityLabel="Add a comment"
          />
        </View>
        <Pressable
          onPress={post}
          disabled={loading}
          style={[s.send, idle && s.sendIdle]}
          accessibilityRole="button"
          accessibilityLabel="Post comment"
          accessibilityState={{ disabled: loading, busy: loading }}
        >
          {loading ? (
            <ActivityIndicator size="small" color={C.primaryDark} />
          ) : (
            <Icon name="send" size="md" color={idle ? C.primaryDark : C.white} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const SIZE = BUTTON.height - 4;

const s = StyleSheet.create({
  area: { gap: SPACE.xs },
  row: { flexDirection: "row", alignItems: "flex-end", gap: SPACE.sm },
  box: {
    flex: 1,
    minWidth: 0,
    minHeight: SIZE,
    maxHeight: 120,
    justifyContent: "center",
    paddingHorizontal: SPACE.lg,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.xxl,
  },
  boxError: { borderColor: C.red, borderWidth: 1.5 },
  input: {
    fontSize: 14,
    color: C.text,
    fontFamily: FONT.regular,
    paddingVertical: SPACE.sm,
  },
  send: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendIdle: { backgroundColor: C.lavender },
  error: { ...TYPE.caption, color: C.red, paddingHorizontal: SPACE.sm },
});
