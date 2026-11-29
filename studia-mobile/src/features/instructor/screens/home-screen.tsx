// home-screen.tsx — Instructor Home: greeting, overview numbers, what needs grading, shortcuts.
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useCallback, useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { Badge, Card, EmptyState, ListRow, ListState, PageTitle, QuickAction, Reveal, SectionHeader, StatCard } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { TONES } from "@/shared/constants/studia-colors";
import { accentTone } from "@/shared/utils/accent";
import { SPACE } from "@/shared/constants/tokens";
import { displayName, tagLabel, useRoleUser } from "@/core/data/storage/session-store";
import { greeting, plural, timeAgo } from "@/features/instructor/logic/format";
import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import { useInstructorStats } from "@/features/instructor/hooks/use-stats";
import type { InstructorClass } from "@/features/instructor/types/instructor";

export default function InstructorHomeScreen() {
  const router = useSafeRouter();
  const user = useRoleUser("instructor");
  const classes = useInstructorClasses();
  const stats = useInstructorStats();

  const nextGrading = stats.data?.nextGrading ?? null;

  // The oldest waiting item first: a quiz opens the grading queue for it, an assignment opens its
  // Student Work tab.
  const openGrading = useCallback(() => {
    if (nextGrading?.kind === "assignment" && nextGrading.classId) {
      router.push({
        pathname: "/instructor/assignment-detail",
        params: { classId: nextGrading.classId, id: nextGrading.refId, tab: "Student Work" },
      });
    } else {
      router.push(nextGrading ? { pathname: "/instructor/grading", params: { quizId: nextGrading.refId } } : "/instructor/grading");
    }
  }, [router, nextGrading]);

  const openClasses = useCallback(() => router.push("/instructor/classes"), [router]);
  const openCreateQuiz = useCallback(() => router.push("/instructor/create-quiz"), [router]);
  const openAnalytics = useCallback(() => router.push("/instructor/analytics"), [router]);
  const openAiQuiz = useCallback(() => router.push("/instructor/ai-quiz"), [router]);
  const openClass = useCallback(
    (id: string) => router.push({ pathname: "/instructor/class-detail", params: { id } }),
    [router],
  );

  const topClasses = useMemo<InstructorClass[]>(
    () => (classes.data ?? []).slice(0, 2),
    [classes.data],
  );

  if (!user) return null;

  return (
    <Screen role="instructor" scope="instructor/home">
      <View style={s.page}>
        <Reveal index={0}>
          <PageTitle
            eyebrow={greeting()}
            title={displayName(user)}
            trailing={<Badge label={tagLabel(user)} />}
          />
        </Reveal>

        <Reveal index={1}>
          <ListState loading={stats.loading} error={null}>
            {stats.data ? (
              <View style={s.block}>
                <View style={s.statRow}>
                  <StatCard label="Classes" value={stats.data.classCount} />
                  <StatCard label="Students" value={stats.data.studentCount} />
                  <StatCard
                    label="To Grade"
                    value={stats.data.pendingCount}
                    tone={stats.data.pendingCount > 0 ? "orange" : "green"}
                    onPress={openGrading}
                  />
                </View>

                {nextGrading ? (
                  <ListRow
                    icon="document-text-outline"
                    iconBg={TONES.orange.bg}
                    iconColor={TONES.orange.fg}
                    eyebrow="Needs grading"
                    title={`${plural(stats.data.pendingCount, "submission")} waiting`}
                    subtitle={`${nextGrading.title}, ${nextGrading.classCode} · Oldest ${timeAgo(nextGrading.oldestAt)}`}
                    onPress={openGrading}
                  />
                ) : (
                  <ListRow
                    icon="checkmark-circle-outline"
                    iconBg={TONES.green.bg}
                    iconColor={TONES.green.fg}
                    title="All caught up"
                    subtitle="No submissions waiting for review."
                  />
                )}
              </View>
            ) : null}
          </ListState>
        </Reveal>

        <Reveal index={2}>
          <Card style={s.actionsCard}>
            <SectionHeader title="Quick actions" compact />
            <View style={s.actions}>
              <QuickAction icon="people-outline" label="My Classes" tone="primary" onPress={openClasses} />
              <QuickAction icon="create-outline" label="Create Quiz" tone="blue" onPress={openCreateQuiz} />
              <QuickAction icon="bar-chart-outline" label="Analytics" tone="green" onPress={openAnalytics} />
              <QuickAction icon="sparkles-outline" label="AI Quiz" tone="gold" onPress={openAiQuiz} />
            </View>
          </Card>
        </Reveal>

        <Reveal index={3}>
          <View style={s.block}>
            <SectionHeader title="My Classes" action="View All" onAction={openClasses} />
            <ListState loading={classes.loading} error={classes.error} onRetry={classes.refetch}>
              {topClasses.length === 0 ? (
                <EmptyState icon="school-outline" title="No classes yet" message="Classes assigned to you will show up here." />
              ) : (
                <View style={s.block}>
                  {topClasses.map((c) => (
                    <ListRow
                      key={c.id}
                      icon="book-outline"
                      iconBg={TONES[accentTone(c.code)].bg}
                      iconColor={TONES[accentTone(c.code)].fg}
                      eyebrow={`${c.code} · ${c.section}`}
                      title={c.title}
                      subtitle={plural(c.studentCount, "student")}
                      onPress={() => openClass(c.id)}
                    />
                  ))}
                </View>
              )}
            </ListState>
          </View>
        </Reveal>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  page: { gap: SPACE.xl },
  block: { gap: SPACE.md },
  statRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.md },
  actions: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", rowGap: SPACE.sm + 2 },
  actionsCard: { gap: SPACE.md },
});
