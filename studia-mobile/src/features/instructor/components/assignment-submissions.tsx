// assignment-submissions.tsx — "Student Work" tab of the instructor assignment detail:
// Turned in / Assigned / Graded counts, a status filter, and one row per student. Tapping a
// student who has turned in opens the grading screen (score + comment).
//   Assigned  = nothing turned in yet (missing, or saved as a draft)
//   Turned in = handed in and waiting for the instructor (submitted or late)
//   Graded    = the instructor saved a score
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Badge, FilterPillSheet, ListRow, ListState, SectionHeader, StatCard, type FilterGroup } from "@/shared/components/ui";
import type { Tone } from "@/shared/constants/studia-colors";
import { SPACE } from "@/shared/constants/tokens";
import { timeAgo } from "@/features/instructor/logic/format";
import { useAssignmentSubmissions } from "@/features/instructor/hooks/use-assignment-submissions";
import type {
  AssignmentSubmission,
  AssignmentSubmissionStatus,
} from "@/features/instructor/data/assignment-submissions-repository";

const FILTERS = ["All", "Turned in", "Late", "Assigned", "Graded"] as const;
type Filter = (typeof FILTERS)[number];
const DEFAULT_FILTERS = { status: "All" };

const STATUS: Record<AssignmentSubmissionStatus, { label: string; tone: Tone }> = {
  missing: { label: "Assigned", tone: "primary" },
  draft: { label: "Draft (not turned in)", tone: "orange" },
  submitted: { label: "Turned in", tone: "blue" },
  late: { label: "Late", tone: "orange" },
  graded: { label: "Graded", tone: "green" },
};

const matches = (s: AssignmentSubmission, f: Filter) =>
  f === "All" ||
  (f === "Turned in" && s.status === "submitted") ||
  (f === "Late" && s.status === "late") ||
  (f === "Assigned" && (s.status === "missing" || s.status === "draft")) ||
  (f === "Graded" && s.status === "graded");

export function AssignmentSubmissions({
  classId,
  assignmentId,
  points,
}: {
  classId: string;
  assignmentId: string;
  /** null = ungraded: "Graded" reads "Returned" and there is no score badge. */
  points: number | null;
}) {
  const router = useSafeRouter();
  const { data, loading, error, refetch } = useAssignmentSubmissions(classId, assignmentId);
  const [filter, setFilter] = useState<Filter>("All");
  const rows = useMemo(() => data ?? [], [data]);
  const shown = useMemo(() => rows.filter((r) => matches(r, filter)), [rows, filter]);

  const doneLabel = points === null ? "Returned" : "Graded";
  const count = useCallback((f: Filter) => rows.filter((r) => matches(r, f)).length, [rows]);
  // "Turned in" on the stat card includes late work; the filter keeps the two apart.
  const turnedIn = count("Turned in") + count("Late");
  const filterGroups = useMemo<FilterGroup[]>(
    () => [
      {
        key: "status",
        title: "Status",
        options: FILTERS.map((f) => ({ value: f, label: f === "Graded" ? doneLabel : f, meta: String(count(f)) })),
      },
    ],
    [count, doneLabel],
  );

  const open = (s: AssignmentSubmission) =>
    router.push({
      pathname: "/instructor/grade-assignment",
      params: { classId, assignmentId, studentId: s.studentId },
    });

  return (
    <View style={s.wrap}>
      <View style={s.stats}>
        <StatCard label="Turned in" value={turnedIn} tone={turnedIn > 0 ? "blue" : undefined} />
        <StatCard label="Assigned" value={count("Assigned")} />
        <StatCard label={doneLabel} value={count("Graded")} tone={count("Graded") > 0 ? "green" : undefined} />
      </View>
      <SectionHeader title={`Students (${rows.length})`} />
      <FilterPillSheet
        groups={filterGroups}
        value={{ status: filter }}
        defaults={DEFAULT_FILTERS}
        onApply={(next) => setFilter(next.status as Filter)}
      />

      <ListState
        loading={loading}
        error={error}
        empty={!loading && shown.length === 0}
        onRetry={refetch}
        emptyIcon="people-outline"
        emptyTitle="No students here"
        emptyMessage="Nobody matches this filter."
      >
        <View style={s.list}>
          {shown.map((r) => {
            const st = STATUS[r.status];
            const canGrade = r.status !== "missing" && r.status !== "draft";
            return (
              <ListRow
                key={r.studentId}
                icon="person-outline"
                title={r.studentName}
                subtitle={r.submittedAt ? `Turned in ${timeAgo(r.submittedAt)}` : st.label}
                trailing={
                  r.status === "graded" ? (
                    <Badge label={r.score === null || points === null ? "Returned" : `${r.score}/${points}`} tone="green" />
                  ) : (
                    <Badge label={st.label} tone={st.tone} />
                  )
                }
                onPress={canGrade ? () => open(r) : undefined}
              />
            );
          })}
        </View>
      </ListState>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: SPACE.sm },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.md },
  list: { gap: SPACE.sm },
});
