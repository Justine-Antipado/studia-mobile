// quiz-submissions.tsx — "Student Work" tab of the instructor quiz detail (same flow as an
// assignment): Turned in / Assigned / Graded counts, then one row per attempt. Tapping a row opens
// the grading screen. Students who have not attempted the quiz yet are only counted (Assigned):
// there is nothing for the instructor to open.
//   Turned in = submitted, waiting for the instructor (an essay or identification answer is unscored)
//   Graded    = released to the student (auto-scored multiple choice is released right away)
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { Badge, ListRow, ListState, SectionHeader, StatCard } from "@/shared/components/ui";
import { SPACE } from "@/shared/constants/tokens";
import { scoreTone, timeAgo } from "@/features/instructor/logic/format";
import { useInstructorClass } from "@/features/instructor/hooks/use-classes";
import { useQuizSubmissions } from "@/features/instructor/hooks/use-submissions";

export function QuizSubmissions({ quizId, classId }: { quizId: string; classId: string }) {
  const router = useSafeRouter();
  const { data, loading, error, refetch } = useQuizSubmissions(quizId);
  const cls = useInstructorClass(classId);
  const rows = useMemo(() => [...(data ?? [])].sort((a, b) => a.studentName.localeCompare(b.studentName)), [data]);

  const graded = rows.filter((r) => r.score !== null).length;
  const turnedIn = rows.length - graded;
  const assigned = Math.max(0, (cls.data?.studentCount ?? rows.length) - rows.length);

  return (
    <View style={s.wrap}>
      <View style={s.stats}>
        <StatCard label="Turned in" value={turnedIn} tone={turnedIn > 0 ? "blue" : undefined} />
        <StatCard label="Assigned" value={assigned} />
        <StatCard label="Graded" value={graded} tone={graded > 0 ? "green" : undefined} />
      </View>
      <SectionHeader title={`Submissions (${rows.length})`} />

      <ListState
        loading={loading}
        error={error}
        empty={!loading && rows.length === 0}
        onRetry={refetch}
        emptyIcon="people-outline"
        emptyTitle="No submissions yet"
        emptyMessage="Students' attempts appear here once they turn them in."
      >
        <View style={s.list}>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              icon="person-outline"
              title={r.studentName}
              subtitle={`Turned in ${timeAgo(r.submittedAt)}${r.late ? " · Late" : ""}`}
              trailing={
                r.score === null ? (
                  <Badge label="Turned in" tone="blue" />
                ) : (
                  <Badge label={`${r.score}/${r.maxScore}`} tone={scoreTone(r.maxScore > 0 ? Math.round((r.score / r.maxScore) * 100) : 0)} />
                )
              }
              onPress={() => router.push({ pathname: "/instructor/grade-submission", params: { id: r.id } })}
            />
          ))}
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
