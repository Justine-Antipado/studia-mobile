// assignment-detail-screen.tsx — instructions, submission, late rule, grade.
// Late rule: allowLate -> submitting after dueAt is tagged "late". !allowLate and overdue ->
// the picked file is saved as a draft only; reopening shows "Turn in" (docs/UI-BRIEF).
import { useState } from "react";
import { Text, View } from "react-native";

import {
  ActionButton,
  Badge,
  Card,
  ConfirmDialog,
  FeedbackNote,
  FormField,
  ListState,
  PageTitle,
  useToast,
} from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import type { Tone } from "@/shared/constants/studia-colors";
import { useRouteIds } from "@/core/logic/route-params";
import { useOpenFile } from "@/features/shared-screens/hooks/use-open-file";
import { useForceBack, useSafeBack } from "@/shared/hooks/use-safe-back";
import { AttachmentRow } from "@/shared/components/ui/attachment-row";
import { dueLabel, isOverdue, scoreTone, toPercent } from "@/features/student/logic/format";
import { validateSubmissionText } from "@/features/student/logic/validators";
import { useAssignment, useAttachAssignment, useTurnInAssignment } from "@/features/student/hooks/use-assignments";
import { useFilePicker } from "@/features/student/hooks/use-file-picker";
import type { Attachment, SubmissionStatus } from "@/features/student/types/student";

const STATUS_TONE: Record<SubmissionStatus, Tone> = {
  assigned: "primary", draft: "orange", submitted: "green", late: "orange", graded: "green",
};
const STATUS_LABEL: Record<SubmissionStatus, string> = {
  assigned: "Assigned", draft: "Draft saved", submitted: "Submitted", late: "Late", graded: "Graded",
};

export default function StudentAssignmentDetail() {
  const { classId, id } = useRouteIds("classId", "id");
  const toast = useToast();
  const { data: assignment, loading, error, refetch } = useAssignment(classId, id);
  const attach = useAttachAssignment(classId ?? "", id ?? "");
  const turnIn = useTurnInAssignment(classId ?? "", id ?? "");
  const filePicker = useFilePicker();

  const [text, setText] = useState("");
  const [file, setFile] = useState<Attachment | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [editing, setEditing] = useState(false);

  // Reset the form when a different (or freshly loaded) assignment arrives — adjusted during
  // render, per https://react.dev/learn/you-might-not-need-an-effect, not in a useEffect.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  if (assignment && assignment.id !== loadedId) {
    setLoadedId(assignment.id);
    setText(assignment.submissionText ?? "");
    setFile(assignment.submissionFile ?? null);
  }

  const isFresh = assignment?.status === "assigned";
  const editable = isFresh || editing;
  // A turned-in (not yet graded) submission can be edited until the deadline closes.
  const canEdit =
    (assignment?.status === "submitted" || assignment?.status === "late") &&
    !(isOverdue(assignment.dueAt) && !assignment.allowLate);
  const dirty = isFresh
    ? text.trim().length > 0 || !!file
    : editing && (text !== (assignment?.submissionText ?? "") || file?.id !== assignment?.submissionFile?.id);
  const fallback = classId ? { pathname: "/student/course-detail" as const, params: { id: classId } } : "/student/courses";
  const goBack = useSafeBack(fallback, { blocked: dirty, onBlocked: () => setConfirmDiscard(true) });
  const openFile = useOpenFile("student");
  const forceBack = useForceBack(fallback);

  const pickFile = async () => {
    const picked = await filePicker.pick();
    if (picked) setFile(picked);
    else if (filePicker.error) toast.show(filePicker.error, { tone: "red" });
  };

  // Two ways to hand in, both always visible on a fresh assignment:
  //   Turn in      — needs a note or a file
  //   Mark as done — turns in with whatever is there, even nothing (the work happened elsewhere, or
  //                  nothing had to be handed in). The instructor can grade it like any turned-in work.
  const submit = async (markDone = false) => {
    const validation = markDone ? validateSubmissionText(text, false) : validateSubmissionText(text, !file);
    if (validation) {
      toast.show(validation, { tone: "red" });
      return;
    }
    const result = await attach.run({ text, file });
    if (!result.ok) {
      toast.show(result.error.message, { tone: "red" });
      return;
    }
    setEditing(false);
    toast.show(result.value.status === "draft" ? "Saved as draft" : editing ? "Submission updated" : markDone ? "Marked as done" : "Turned in", { tone: "green" });
  };

  const startEdit = () => {
    setText(assignment?.submissionText ?? "");
    setFile(assignment?.submissionFile ?? null);
    setEditing(true);
  };
  const cancelEdit = () => setEditing(false);

  const turnInDraft = async () => {
    const result = await turnIn.run(undefined);
    toast.show(result.ok ? "Turned in" : result.error.message, { tone: result.ok ? "green" : "red" });
  };

  return (
    <Screen role="student" scope="student/assignment-detail">
      <PageTitle title={assignment?.title ?? "Assignment"} onBack={goBack} />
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
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: SPACE.sm }}>
                <Text style={TYPE.h3} numberOfLines={1}>{assignment.points === null ? "Ungraded" : `${assignment.points} points`}</Text>
                <Badge label={STATUS_LABEL[assignment.status]} tone={STATUS_TONE[assignment.status]} />
              </View>
              <Text style={[TYPE.muted, { marginTop: 4 }]}>{dueLabel(assignment.dueAt)}</Text>
              <Text style={[TYPE.body, { marginTop: SPACE.sm }]}>{assignment.instructions}</Text>
            </Card>

            {assignment.attachments.length > 0 ? (
              <View style={{ gap: SPACE.sm }}>
                <Text style={TYPE.label}>Brief</Text>
                {assignment.attachments.map((a) => <AttachmentRow key={a.id} attachment={a} onPress={() => openFile(a.id)} />)}
              </View>
            ) : null}

            {assignment.status === "graded" ? (
              <Card>
                <Text style={TYPE.label}>{assignment.score === null || assignment.points === null ? "Reviewed" : "Your grade"}</Text>
                {assignment.score === null || assignment.points === null ? (
                  <Badge label="Returned by your instructor" tone="green" />
                ) : (
                  <>
                    <Text style={[TYPE.h1, { marginTop: 4 }]}>
                      {assignment.score}/{assignment.points}
                    </Text>
                    <Badge
                      label={`${toPercent(assignment.score, assignment.points)}%`}
                      tone={scoreTone(toPercent(assignment.score, assignment.points))}
                    />
                  </>
                )}
                {/* Same presentation as the quiz result and the Grades tab (G2). */}
                <View style={{ marginTop: SPACE.sm }}>
                  <FeedbackNote feedback={assignment.feedback} />
                </View>
              </Card>
            ) : null}

            {(assignment.status === "submitted" || assignment.status === "late") && !editing ? (
              <View style={{ gap: SPACE.sm }}>
                <Text style={TYPE.label}>Your submission</Text>
                {assignment.submissionText ? <Text style={TYPE.body}>{assignment.submissionText}</Text> : null}
                {assignment.submissionFile ? <AttachmentRow attachment={assignment.submissionFile} onPress={() => openFile(assignment.submissionFile!.id)} /> : null}
                {canEdit ? <ActionButton label="Edit submission" icon="create-outline" variant="secondary" onPress={startEdit} /> : null}
              </View>
            ) : null}

            {assignment.status === "draft" ? (
              <View style={{ gap: SPACE.md }}>
                <Badge
                  label={
                    isOverdue(assignment.dueAt) && !assignment.allowLate
                      ? "Deadline passed — late work isn't allowed. Ask your instructor to reopen it."
                      : "Saved as a draft until you turn it in"
                  }
                  tone="orange"
                />
                {assignment.submissionText ? <Text style={TYPE.body}>{assignment.submissionText}</Text> : null}
                {assignment.submissionFile ? <AttachmentRow attachment={assignment.submissionFile} onPress={() => openFile(assignment.submissionFile!.id)} /> : null}
                {isOverdue(assignment.dueAt) && !assignment.allowLate ? null : (
                  <ActionButton label="Turn in" icon="checkmark-circle-outline" loading={turnIn.loading} onPress={turnInDraft} />
                )}
              </View>
            ) : null}

            {editable ? (
              <View style={{ gap: SPACE.md }}>
                <FormField
                  label="Note (optional)"
                  value={text}
                  onChangeText={setText}
                  multiline
                  maxLength={4000}
                />
                {file ? <AttachmentRow attachment={file} onPress={() => setFile(null)} /> : null}
                <ActionButton label={file ? "Replace file" : "Attach file"} icon="attach-outline" variant="secondary" onPress={pickFile} />
                <ActionButton
                  label={editing ? "Save changes" : "Turn in"}
                  icon="send-outline"
                  loading={attach.loading}
                  onPress={() => submit()}
                />
                {!editing ? (
                  <ActionButton
                    label="Mark as done"
                    icon="checkmark-done-outline"
                    variant="secondary"
                    loading={attach.loading}
                    onPress={() => submit(true)}
                  />
                ) : null}
                {editing ? <ActionButton label="Cancel" variant="secondary" onPress={cancelEdit} /> : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </ListState>

      <ConfirmDialog
        visible={confirmDiscard}
        title="Discard this submission?"
        message="Your note and attached file have not been turned in yet."
        confirmLabel="Discard"
        onConfirm={() => {
          setConfirmDiscard(false);
          forceBack();
        }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </Screen>
  );
}
