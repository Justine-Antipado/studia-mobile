// announcement-detail-screen.tsx — announcement body + comments (post as instructor, delete any),
// delete the announcement itself.
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet } from "react-native";

import { AnnouncementThread, ConfirmDialog, Icon, ListState, PageTitle, useToast } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { C } from "@/shared/constants/studia-colors";
import { BUTTON, HIT_SLOP } from "@/shared/constants/tokens";
import { useRouteIds } from "@/core/logic/route-params";
import { useSafeBack } from "@/shared/hooks/use-safe-back";
import { timeAgo } from "@/features/instructor/logic/format";
import { validateCommentText } from "@/features/student/logic/validators";
import { useAddComment, useAnnouncement, useDeleteAnnouncement, useDeleteComment } from "@/features/instructor/hooks/use-announcements";

export default function InstructorAnnouncementDetailScreen() {
  const { classId, id } = useRouteIds("classId", "id");
  const router = useRouter();
  const toast = useToast();
  const goBack = useSafeBack(classId ? { pathname: "/instructor/class-detail", params: { id: classId } } : "/instructor/classes");
  const { data: announcement, loading, error, refetch } = useAnnouncement(classId, id);
  const addComment = useAddComment(classId ?? "", id ?? "");
  const { run: deleteComment } = useDeleteComment(classId ?? "", id ?? "");
  const deleteAnnouncement = useDeleteAnnouncement(classId ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const removeAnnouncement = async () => {
    if (!id) return;
    const result = await deleteAnnouncement.run(id);
    setConfirmDelete(false);
    if (result.ok && classId) router.replace({ pathname: "/instructor/class-detail", params: { id: classId } });
  };

  const removeComment = useCallback(
    (commentId: string) =>
      void deleteComment(commentId).then((r) => {
        if (!r.ok) toast.show(r.error.message, { tone: "red" });
      }),
    [deleteComment, toast],
  );

  return (
    <Screen role="instructor" scroll={false} scope="instructor/announcement-detail">
      <PageTitle
        title="Announcement"
        onBack={goBack}
        trailing={
          announcement ? (
            <Pressable
              onPress={() => setConfirmDelete(true)}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Delete announcement"
              style={s.delete}
            >
              <Icon name="trash-outline" size="md" color={C.red} />
            </Pressable>
          ) : null
        }
      />
      <ListState
        loading={loading}
        error={error}
        empty={!loading && !announcement}
        onRetry={refetch}
        emptyIcon="megaphone-outline"
        emptyTitle="Announcement not found"
      >
        {announcement ? (
          <AnnouncementThread
            announcement={announcement}
            postedLabel={timeAgo(announcement.postedAt)}
            canDelete="any"
            onDeleteComment={removeComment}
            validate={validateCommentText}
            onSubmit={addComment.run}
            posting={addComment.loading}
          />
        ) : null}
      </ListState>

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this announcement?"
        message="Students will no longer see it or its comments."
        confirmLabel="Delete"
        busy={deleteAnnouncement.loading}
        onConfirm={removeAnnouncement}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  delete: {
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
