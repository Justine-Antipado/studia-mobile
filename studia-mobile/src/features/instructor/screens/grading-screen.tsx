// grading-screen.tsx — everything waiting for a grade (quiz attempts that need review AND turned-in
// assignments with no grade yet), oldest first, filterable by class. Opened from Home.
import type { Href } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { AppList, FilterPillSheet, ListRow, ListState, PageTitle, type FilterGroup } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { TONES } from "@/shared/constants/studia-colors";
import { SPACE } from "@/shared/constants/tokens";
import { useSafeBack } from "@/shared/hooks/use-safe-back";
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { plural, timeAgo } from "@/features/instructor/logic/format";
import { usePendingAssignmentWork } from "@/features/instructor/hooks/use-assignment-submissions";
import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import { useAllSubmissions } from "@/features/instructor/hooks/use-submissions";

type ToGrade = {
  id: string;
  kind: "quiz" | "assignment";
  classId: string;
  classCode: string;
  title: string;
  studentName: string;
  submittedAt: string;
  open: Href;
};

const ALL_CLASSES = "all";
const DEFAULT_FILTERS = { class: ALL_CLASSES };
/** Stable empty list: the loading / error / empty states are drawn by ListState below the rows. */
const NO_ROWS: ToGrade[] = [];

export default function GradingScreen() {
  const router = useSafeRouter();
  const goBack = useSafeBack("/instructor/home");
  const classes = useInstructorClasses();
  const submissions = useAllSubmissions();
  const assignments = usePendingAssignmentWork();
  const [classId, setClassId] = useState(ALL_CLASSES);

  const loading = submissions.loading || assignments.loading;
  const error = submissions.error ?? assignments.error;
  const refetchSubmissions = submissions.refetch;
  const refetchAssignments = assignments.refetch;
  const refetch = useCallback(() => {
    refetchSubmissions();
    refetchAssignments();
  }, [refetchSubmissions, refetchAssignments]);

  const pending = useMemo<ToGrade[]>(() => {
    const quizzes = (submissions.data ?? [])
      .filter((x) => x.score === null)
      .map<ToGrade>((x) => ({
        id: `quiz:${x.id}`,
        kind: "quiz",
        classId: x.classId,
        classCode: x.classCode,
        title: x.quizTitle,
        studentName: x.studentName,
        submittedAt: x.submittedAt,
        open: { pathname: "/instructor/grade-submission", params: { id: x.id } },
      }));
    const work = (assignments.data ?? []).map<ToGrade>((x) => ({
      id: `assignment:${x.assignmentId}:${x.studentId}`,
      kind: "assignment",
      classId: x.classId,
      classCode: x.classCode,
      title: x.assignmentTitle,
      studentName: x.studentName,
      submittedAt: x.submittedAt,
      open: { pathname: "/instructor/grade-assignment", params: { classId: x.classId, assignmentId: x.assignmentId, studentId: x.studentId } },
    }));
    return [...quizzes, ...work].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  }, [submissions.data, assignments.data]);

  // Every class is offered, even one with nothing waiting. A class that has pending work but is not
  // in the list (archived) is added so its rows can still be singled out.
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    (classes.data ?? []).forEach((c) => map.set(c.id, `${c.code} · ${c.section}`));
    pending.forEach((x) => {
      if (!map.has(x.classId)) map.set(x.classId, x.classCode);
    });
    return Array.from(map, ([value, label]) => ({ value, label }));
  }, [classes.data, pending]);

  const active = classOptions.some((c) => c.value === classId) ? classId : ALL_CLASSES;
  const visible = useMemo(
    () => (active === ALL_CLASSES ? pending : pending.filter((x) => x.classId === active)),
    [pending, active],
  );

  const filterGroups = useMemo<FilterGroup[]>(
    () => [{ key: "class", title: "Class", options: [{ value: ALL_CLASSES, label: "All classes" }, ...classOptions] }],
    [classOptions],
  );

  const renderRow = useCallback(
    (x: ToGrade) => (
      <ListRow
        icon={x.kind === "quiz" ? "help-circle-outline" : "document-text-outline"}
        iconBg={TONES.orange.bg}
        iconColor={TONES.orange.fg}
        eyebrow={`${x.classCode} · ${x.title}`}
        title={x.studentName}
        subtitle={`${x.kind === "quiz" ? "Quiz" : "Assignment"} · Submitted ${timeAgo(x.submittedAt)}`}
        onPress={() => router.push(x.open)}
      />
    ),
    [router],
  );

  // The page chrome rides inside the list so the list itself starts at the top of the content
  // area: pull-to-refresh then comes from directly under the header, exactly like Home.
  const chrome = (
    <View style={s.chrome}>
      <PageTitle title="Needs Grading" subtitle={`${plural(visible.length, "submission")} waiting, oldest first`} onBack={goBack} />

      {classOptions.length > 1 ? (
        <FilterPillSheet
          groups={filterGroups}
          value={{ class: active }}
          defaults={DEFAULT_FILTERS}
          onApply={(next) => setClassId(next.class)}
        />
      ) : null}
    </View>
  );

  return (
    <Screen
      role="instructor"
      scroll={false}
      listToBottom
      scope="instructor/grading"
      contentStyle={s.flush}
      refreshing={loading}
      onRefresh={refetch}
    >
      <AppList
        data={loading || error ? NO_ROWS : visible}
        renderRow={renderRow}
        header={chrome}
        footer={
          <ListState
            loading={loading}
            error={error}
            onRetry={refetch}
            empty={!loading && visible.length === 0}
            emptyIcon="checkmark-done-outline"
            emptyTitle="All caught up"
            emptyMessage={active === ALL_CLASSES ? "Every submission has been graded." : "Nothing to grade in this class."}
          >
            {null}
          </ListState>
        }
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  // Screen's fixed padding is moved onto the list header so the scroll area (and the refresh
  // spinner) starts flush under the header; the spacing on screen is unchanged.
  flush: { paddingTop: 0 },
  chrome: { paddingTop: SPACE.md + 2, paddingBottom: SPACE.md + 2, gap: SPACE.md + 2 },
});
