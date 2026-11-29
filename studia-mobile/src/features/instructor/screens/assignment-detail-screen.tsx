// assignment-detail-screen.tsx — instructor view, two tabs (same flow as Google Classroom):
//   Instructions  — points, due date, late rule, instructions, attachments
//   Student Work  — Turned in / Assigned / Graded counts; tap a student to grade and comment
// Edit and Delete live in the ⋮ menu.
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { ActionMenu, Badge, Card, ConfirmDialog, HorizontalChipBar, ListState, PageTitle } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import { useRouteEnum, useRouteIds } from "@/core/logic/route-params";
import { useOpenFile } from "@/features/shared-screens/hooks/use-open-file";
import { useSafeBack } from "@/shared/hooks/use-safe-back";
import { AttachmentRow } from "@/shared/components/ui/attachment-row";
import { AssignmentSubmissions } from "@/features/instructor/components/assignment-submissions";
import { dueLabel } from "@/features/instructor/logic/format";
import { useDeleteAssignment, useInstructorAssignment } from "@/features/instructor/hooks/use-assignments";

const TABS = ["Instructions", "Student Work"] as const;
type Tab = (typeof TABS)[number];

export default function InstructorAssignmentDetailScreen() {
  const { classId, id } = useRouteIds("classId", "id");
  const router = useSafeRouter();
  const goBack = useSafeBack(classId ? { pathname: "/instructor/class-detail", params: { id: classId } } : "/instructor/classes");
  const openFile = useOpenFile("instructor");
  const { data: assignment, loading, error, refetch } = useInstructorAssignment(classId, id);
  const deleteAssignment = useDeleteAssignment(classId ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useRouteEnum<Tab>("tab", TABS, "Instructions");

  const remove = async () => {
    if (!id) return;
    const result = await deleteAssignment.run(id);
    setConfirmDelete(false);
    if (result.ok && classId) router.replace({ pathname: "/instructor/class-detail", params: { id: classId } });
  };

  return (
    <Screen role="instructor" scope="instructor/assignment-detail">
      <PageTitle
        title={assignment?.title ?? "Assignment"}
        onBack={goBack}
        trailing={
          assignment ? (
            <ActionMenu
              title="Assignment"
              items={[
                {
                  label: "Edit",
                  icon: "create-outline",
                  onPress: () => router.push({ pathname: "/instructor/edit-assignment", params: { classId: classId ?? "", id: id ?? "" } }),
                },
                { label: "Delete", icon: "trash-outline", danger: true, onPress: () => setConfirmDelete(true) },
              ]}
            />
          ) : null
        }
      />
      <ListState
        loading={loading}
        error={error}
        empty={!loading && !assignment}
        onRetry={refetch}
        emptyIcon="document-text-outline"
        emptyTitle="Assignment not found"
      >
        {assignment ? (
          <View style={{ gap: SPACE.lg }}>
            <HorizontalChipBar items={TABS} value={tab} onChange={setTab} label="Assignment sections" />

            {tab === "Instructions" ? (
              <>
                <Card>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: SPACE.sm }}>
                    <Text style={TYPE.h3} numberOfLines={1}>{assignment.points === null ? "Ungraded" : `${assignment.points} points`}</Text>
                    <Badge label={assignment.allowLate ? "Late allowed" : "No late submissions"} tone={assignment.allowLate ? "blue" : "orange"} />
                  </View>
                  <Text style={[TYPE.muted, { marginTop: 4 }]}>{dueLabel(assignment.dueAt)}</Text>
                  <Text style={[TYPE.body, { marginTop: SPACE.sm }]}>{assignment.instructions}</Text>
                </Card>

                {assignment.attachments.length > 0 ? (
                  <View style={{ gap: SPACE.sm }}>
                    <Text style={TYPE.label}>Attachments</Text>
                    {assignment.attachments.map((a) => <AttachmentRow key={a.id} attachment={a} onPress={() => openFile(a.id)} />)}
                  </View>
                ) : null}
              </>
            ) : classId && id ? (
              <AssignmentSubmissions classId={classId} assignmentId={id} points={assignment.points} />
            ) : null}
          </View>
        ) : null}
      </ListState>

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this assignment?"
        message="Students will no longer see it, and any submissions will be lost."
        confirmLabel="Delete"
        busy={deleteAssignment.loading}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
  );
}
