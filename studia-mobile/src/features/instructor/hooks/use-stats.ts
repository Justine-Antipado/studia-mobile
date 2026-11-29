// use-stats.ts — Home overview numbers, derived from the classes + quiz and assignment submissions.
import { useMemo } from "react";

import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import { usePendingAssignmentWork } from "@/features/instructor/hooks/use-assignment-submissions";
import { useAllSubmissions } from "@/features/instructor/hooks/use-submissions";
import type { GradingGroup, InstructorStats } from "@/features/instructor/types/instructor";

export function useInstructorStats(): { data: InstructorStats | undefined; loading: boolean } {
  const classes = useInstructorClasses();
  const submissions = useAllSubmissions();
  const assignments = usePendingAssignmentWork();

  const data = useMemo<InstructorStats | undefined>(() => {
    if (!classes.data || !submissions.data || !assignments.data) return undefined;
    // "To Grade" = quiz attempts that still need review + turned-in assignments with no grade yet.
    const groups = new Map<string, GradingGroup>();
    let pendingCount = 0;
    const add = (key: string, base: Omit<GradingGroup, "count" | "oldestAt">, at: string) => {
      pendingCount++;
      const g = groups.get(key);
      if (!g) groups.set(key, { ...base, count: 1, oldestAt: at });
      else {
        g.count++;
        if (at < g.oldestAt) g.oldestAt = at;
      }
    };
    for (const s of submissions.data) {
      if (s.score !== null) continue;
      add(`quiz:${s.quizId}`, { kind: "quiz", refId: s.quizId, classId: null, title: s.quizTitle, classCode: s.classCode }, s.submittedAt);
    }
    for (const a of assignments.data) {
      add(`assignment:${a.assignmentId}`, { kind: "assignment", refId: a.assignmentId, classId: a.classId, title: a.assignmentTitle, classCode: a.classCode }, a.submittedAt);
    }
    const nextGrading = Array.from(groups.values()).sort((a, b) => a.oldestAt.localeCompare(b.oldestAt))[0] ?? null;
    return {
      classCount: classes.data.length,
      studentCount: classes.data.reduce((n, c) => n + c.studentCount, 0),
      pendingCount,
      nextGrading,
    };
  }, [classes.data, submissions.data, assignments.data]);

  return { data, loading: classes.loading || submissions.loading || assignments.loading };
}
