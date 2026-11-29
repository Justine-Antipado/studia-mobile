// announcement-detail-screen.tsx — announcement body + comments (add/delete own comment).
import { useCallback } from "react";

import { AnnouncementThread, ListState, PageTitle, useToast } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { useRouteIds } from "@/core/logic/route-params";
import { useSafeBack } from "@/shared/hooks/use-safe-back";
import { dueLabel as postedLabel } from "@/features/student/logic/format";
import { validateCommentText } from "@/features/student/logic/validators";
import { useAddComment, useAnnouncement, useDeleteComment } from "@/features/student/hooks/use-announcements";

export default function StudentAnnouncementDetail() {
  const { classId, id } = useRouteIds("classId", "id");
  const goBack = useSafeBack(classId ? { pathname: "/student/course-detail", params: { id: classId } } : "/student/courses");
  const toast = useToast();
  const { data: announcement, loading, error, refetch } = useAnnouncement(classId, id);
  const addComment = useAddComment(classId ?? "", id ?? "");
  const { run: deleteComment } = useDeleteComment(classId ?? "", id ?? "");

  const removeComment = useCallback(
    (commentId: string) =>
      void deleteComment(commentId).then((r) => {
        if (!r.ok) toast.show(r.error.message, { tone: "red" });
      }),
    [deleteComment, toast],
  );

  return (
    <Screen role="student" scroll={false} scope="student/announcement-detail">
      <PageTitle title="Announcement" onBack={goBack} />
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
            postedLabel={postedLabel(announcement.postedAt)}
            onDeleteComment={removeComment}
            validate={validateCommentText}
            onSubmit={addComment.run}
            posting={addComment.loading}
          />
        ) : null}
      </ListState>
    </Screen>
  );
}
