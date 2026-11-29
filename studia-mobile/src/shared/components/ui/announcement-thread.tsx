// announcement-thread.tsx — announcement card + comments + composer, shared by both roles.
// Only the comment list scrolls: the announcement stays above it and the composer stays pinned
// below, so a long thread never pushes them off the page. The screen must be scroll={false}.
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import type { Comment } from "@/core/types/content";
import { AppList } from "@/shared/components/ui/app-list";
import { Avatar } from "@/shared/components/ui/avatar";
import { Badge } from "@/shared/components/ui/badge";
import { Card } from "@/shared/components/ui/card";
import { CommentComposer, type CommentComposerProps } from "@/shared/components/ui/comment-composer";
import { CommentRow } from "@/shared/components/ui/comment-row";
import { SectionHeader } from "@/shared/components/ui/section-header";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import { useKeyboardVisible } from "@/shared/hooks/use-keyboard";

/** Share of the window the announcement may take before its own text starts to scroll. */
const CARD_MAX_SHARE = 0.32;

type Props = {
  announcement: {
    authorId: string | null;
    authorName: string;
    title: string;
    body: string;
    pinned: boolean;
    comments: readonly Comment[];
  };
  postedLabel: string;
  /** "own" = student (own comments only), "any" = instructor moderation. */
  canDelete?: "own" | "any";
  onDeleteComment: (commentId: string) => void;
  validate: CommentComposerProps["validate"];
  onSubmit: CommentComposerProps["onSubmit"];
  posting?: boolean;
};

export function AnnouncementThread({
  announcement,
  postedLabel,
  canDelete = "own",
  onDeleteComment,
  validate,
  onSubmit,
  posting,
}: Props) {
  const { height } = useWindowDimensions();
  // The card makes way while typing: with the keyboard up there is only room for the comments.
  const keyboardVisible = useKeyboardVisible();
  // Bumped after each successful post so the list jumps down to the new comment.
  const [posted, setPosted] = useState(0);

  const submit = useCallback(
    async (text: string) => {
      const result = await onSubmit(text);
      if (result.ok) setPosted((n) => n + 1);
      return result;
    },
    [onSubmit],
  );

  const renderRow = useCallback(
    (c: Comment) => (
      <CommentRow comment={c} canDelete={canDelete} onDelete={() => onDeleteComment(c.id)} />
    ),
    [canDelete, onDeleteComment],
  );

  return (
    <View style={s.root}>
      {keyboardVisible ? null : (
        <Card padded={false} style={[s.card, { maxHeight: height * CARD_MAX_SHARE }]}>
          <ScrollView style={s.cardScroll} contentContainerStyle={s.cardContent}>
            <View style={s.authorRow}>
              <Avatar name={announcement.authorName} userId={announcement.authorId} size={32} />
              <Text style={[TYPE.bodyStrong, s.flex]} numberOfLines={1}>
                {announcement.authorName}
              </Text>
              <Badge label="Instructor" tone="primary" />
            </View>
            <View style={s.titleRow}>
              <Text style={[TYPE.h2, s.flex]} numberOfLines={3}>
                {announcement.title}
              </Text>
              {announcement.pinned ? <Badge label="Pinned" tone="gold" /> : null}
            </View>
            <Text style={[TYPE.caption, s.posted]}>{postedLabel}</Text>
            <Text style={[TYPE.body, s.body]}>{announcement.body}</Text>
          </ScrollView>
        </Card>
      )}

      <SectionHeader title={`Comments (${announcement.comments.length})`} />
      <View style={s.flex}>
        <AppList data={announcement.comments} renderRow={renderRow} scrollToEndSignal={posted} />
      </View>

      <CommentComposer validate={validate} onSubmit={submit} loading={posting} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, gap: SPACE.md },
  flex: { flex: 1 },
  card: { flexShrink: 1, overflow: "hidden" },
  cardScroll: { flexGrow: 0 },
  cardContent: { padding: SPACE.lg },
  authorRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  titleRow: { flexDirection: "row", gap: SPACE.sm, marginTop: SPACE.sm },
  posted: { marginTop: SPACE.xs },
  body: { marginTop: SPACE.sm },
});
