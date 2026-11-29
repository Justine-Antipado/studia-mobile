// ai-chat-history-sheet.tsx — the AI chat's past conversations, newest activity first: the general
// ones and those of every class the user still owns or is enrolled in, archived ones included (the
// database decides, my_ai_chat_sessions). Tapping one reopens it, files and all, so the user can
// read and continue it; the trash button deletes it after a confirm.
import { memo, useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import type { ChatSession } from "@/features/shared-screens/data/ai-chat-repository";
import { useAiSessions, useDeleteAiSession } from "@/features/shared-screens/hooks/use-ai-sessions";
import { AppList } from "@/shared/components/ui/app-list";
import { BottomSheet } from "@/shared/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/shared/components/ui/confirm-dialog";
import { Icon } from "@/shared/components/ui/icon";
import { ListRow } from "@/shared/components/ui/list-row";
import { ListState } from "@/shared/components/ui/list-state";
import { useToast } from "@/shared/components/ui/toast";
import { C } from "@/shared/constants/studia-colors";
import { BUTTON, HIT_SLOP } from "@/shared/constants/tokens";
import { timeAgo } from "@/shared/utils/format";

const SHEET_HEIGHT = 560;
const GENERAL_LABEL = "General";
const EMPTY: ChatSession[] = [];

export function AiChatHistorySheet({
  visible,
  onClose,
  activeId,
  openingId,
  onOpen,
  onDeleted,
}: {
  visible: boolean;
  onClose: () => void;
  /** The stored id of the conversation on screen. */
  activeId: string | null;
  /** The conversation being loaded, if any. */
  openingId: string | null;
  onOpen: (session: ChatSession) => void;
  onDeleted: (session: ChatSession) => void;
}) {
  const { data, loading, error, refetch } = useAiSessions(visible);
  const del = useDeleteAiSession();
  const toast = useToast();
  const [confirm, setConfirm] = useState<ChatSession | null>(null);

  const sessions = data ?? EMPTY;

  const askDelete = useCallback((session: ChatSession) => setConfirm(session), []);
  const cancelDelete = useCallback(() => setConfirm(null), []);
  const doDelete = useCallback(async () => {
    if (!confirm) return;
    const res = await del.run(confirm);
    setConfirm(null);
    if (!res.ok) return toast.show(res.error.message, { tone: "red" });
    onDeleted(confirm);
    toast.show("Conversation deleted.");
  }, [confirm, del, onDeleted, toast]);

  const renderRow = useCallback(
    (session: ChatSession) => (
      <SessionRow
        session={session}
        classLabel={session.classId ? (session.classLabel ?? "Class") : GENERAL_LABEL}
        active={session.id === activeId}
        opening={session.id === openingId}
        disabled={!!openingId}
        onOpen={onOpen}
        onDelete={askDelete}
      />
    ),
    [activeId, openingId, onOpen, askDelete],
  );

  return (
    <BottomSheet visible={visible} title="Chat history" onClose={onClose} scroll={false} height={SHEET_HEIGHT}>
      <ListState
        loading={loading && !data}
        error={data ? null : error}
        onRetry={refetch}
        empty={sessions.length === 0}
        emptyIcon="chatbubbles-outline"
        emptyTitle="No conversations yet"
        emptyMessage="Your chats with STUDIA AI will show up here."
      >
        <AppList data={sessions} renderRow={renderRow} />
      </ListState>
      <ConfirmDialog
        visible={!!confirm}
        title="Delete this conversation?"
        message="It will be removed from your history for good."
        icon="trash-outline"
        confirmLabel="Delete"
        busy={del.loading}
        onConfirm={doDelete}
        onCancel={cancelDelete}
      />
    </BottomSheet>
  );
}

const SessionRow = memo(function SessionRow({
  session,
  classLabel,
  active,
  opening,
  disabled,
  onOpen,
  onDelete,
}: {
  session: ChatSession;
  classLabel: string;
  active: boolean;
  opening: boolean;
  disabled: boolean;
  onOpen: (session: ChatSession) => void;
  onDelete: (session: ChatSession) => void;
}) {
  const open = useCallback(() => !disabled && onOpen(session), [disabled, onOpen, session]);
  const remove = useCallback(() => onDelete(session), [onDelete, session]);
  const when = timeAgo(session.lastAt);
  return (
    <ListRow
      title={session.title}
      eyebrow={classLabel}
      subtitle={active ? `Open now · ${when}` : when}
      icon={session.classId ? "school-outline" : "chatbubbles-outline"}
      chevron={false}
      onPress={open}
      trailing={
        opening ? (
          <View style={s.action}>
            <ActivityIndicator color={C.primary} />
          </View>
        ) : (
          <Pressable
            onPress={remove}
            disabled={disabled}
            hitSlop={HIT_SLOP}
            style={s.action}
            accessibilityRole="button"
            accessibilityLabel="Delete conversation"
          >
            <Icon name="trash-outline" size="md" color={C.muted} />
          </Pressable>
        )
      }
    />
  );
});

const s = StyleSheet.create({
  action: { width: BUTTON.icon, height: BUTTON.icon, alignItems: "center", justifyContent: "center" },
});
