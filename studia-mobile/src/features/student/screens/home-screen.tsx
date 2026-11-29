// home-screen.tsx — greeting, quick actions, today's tasks, upcoming deadlines, continue learning.
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useCallback, useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { Badge, Card, EmptyState, ListRow, ListState, PageTitle, QuickAction, Reveal, SectionHeader, StatCard } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { TONES } from "@/shared/constants/studia-colors";
import { SPACE } from "@/shared/constants/tokens";
import { displayName, tagLabel, useRoleUser } from "@/core/data/storage/session-store";
import { ClassCard } from "@/features/student/components/class-card";
import { TaskRow } from "@/features/student/components/task-row";
import { dueLabel, greeting } from "@/features/student/logic/format";
import { matchesTab, type TaskTab } from "@/features/student/logic/task-filters";
import { useClasses } from "@/features/student/hooks/use-classes";
import { useTasks } from "@/features/student/hooks/use-tasks";
import type { Task } from "@/features/student/types/student";

export default function StudentHome() {
  const router = useSafeRouter();
  const user = useRoleUser("student");
  const classes = useClasses();
  const tasks = useTasks();

  // Derived once per data change: Home re-renders on every cache notification, and these
  // feed memoized rows, so recomputing them would re-render every row for nothing.
  // The buckets are the To-do filters themselves, so a card's number always matches the list it opens.
  const { todayTasks, upcoming, todayCount, upcomingCount, overdueCount } = useMemo(() => {
    const all = tasks.data ?? [];
    const today = all.filter((t) => matchesTab(t, "Today"));
    const rest = all.filter((t) => matchesTab(t, "Upcoming"));
    return {
      todayTasks: today.slice(0, 3),
      upcoming: rest.slice(0, 3),
      todayCount: today.length,
      upcomingCount: rest.length,
      overdueCount: all.filter((t) => matchesTab(t, "Overdue")).length,
    };
  }, [tasks.data]);

  const continueLearning = useMemo(
    () => {
      // In-progress classes first; a class with no progress yet still belongs here so the section is never empty.
      const open = (classes.data ?? []).filter((c) => c.progress < 1);
      return open.sort((a, b) => b.progress - a.progress).slice(0, 2);
    },
    [classes.data],
  );

  const go = useCallback((path: "courses" | "planner" | "ai") =>
    router.push(`/student/${path}`), [router]);
  // Always sends the filter, so "View All" never inherits the one left over from a stat card.
  const goTodo = useCallback((tab: TaskTab) =>
    router.push({ pathname: "/student/todo", params: { tab } }), [router]);

  const openCourses = useCallback(() => go("courses"), [go]);
  const openTodo = useCallback(() => goTodo("All"), [goTodo]);
  const openDueToday = useCallback(() => goTodo("Today"), [goTodo]);
  const openUpcoming = useCallback(() => goTodo("Upcoming"), [goTodo]);
  const openOverdue = useCallback(() => goTodo("Overdue"), [goTodo]);
  const openPlanner = useCallback(() => go("planner"), [go]);
  const openAi = useCallback(() => go("ai"), [go]);

  const openTask = useCallback(
    (task: Task) =>
      router.push(
        task.kind === "assignment"
          ? { pathname: "/student/assignment-detail", params: { classId: task.classId, id: task.refId } }
          : { pathname: "/student/quiz-take", params: { classId: task.classId, quizId: task.refId } },
      ),
    [router],
  );

  const openClass = useCallback(
    (id: string) => router.push({ pathname: "/student/course-detail", params: { id } }),
    [router],
  );

  if (!user) return null;

  return (
    <Screen
      role="student"
      scope="student/home"
      refreshing={tasks.loading && !!tasks.data}
      onRefresh={tasks.refetch}
    >
      <View style={s.page}>
        <Reveal index={0}>
          <PageTitle
            eyebrow={greeting()}
            title={displayName(user)}
            trailing={<Badge label={tagLabel(user)} />}
          />
        </Reveal>

        <Reveal index={1}>
          {/* Two explicit rows: four cards do not fit one row, and wrapping would leave 3 + 1. */}
          <View style={s.stats}>
            <View style={s.statRow}>
              <StatCard label="Courses" value={classes.data?.length ?? 0} onPress={openCourses} />
              <StatCard
                label="Due Today"
                value={todayCount}
                tone={todayCount > 0 ? "orange" : "green"}
                onPress={openDueToday}
              />
            </View>
            <View style={s.statRow}>
              <StatCard label="Upcoming" value={upcomingCount} tone="blue" onPress={openUpcoming} />
              <StatCard label="Overdue" value={overdueCount} tone="red" onPress={openOverdue} />
            </View>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Card style={s.actionsCard}>
            <SectionHeader title="Quick actions" compact />
            <View style={s.actions}>
              <QuickAction icon="book-outline" label="My Courses" onPress={openCourses} />
              <QuickAction icon="checkbox-outline" label="To-do" tone="green" onPress={openTodo} />
              <QuickAction icon="calendar-outline" label="Planner" tone="blue" onPress={openPlanner} />
              <QuickAction icon="sparkles-outline" label="AI Assistant" tone="gold" onPress={openAi} />
            </View>
          </Card>
        </Reveal>

        <Reveal index={3}>
          <View style={s.block}>
            <SectionHeader title="Today's tasks" action="View All" onAction={openTodo} />
            <ListState loading={tasks.loading} error={tasks.error} onRetry={tasks.refetch}>
              {todayTasks.length === 0 ? (
                // Overdue work is not "today's", but the student is not caught up while it exists.
                <ListRow
                  icon={overdueCount > 0 ? "alert-circle-outline" : "checkmark-circle-outline"}
                  iconBg={overdueCount > 0 ? TONES.red.bg : TONES.green.bg}
                  iconColor={overdueCount > 0 ? TONES.red.fg : TONES.green.fg}
                  title={overdueCount > 0 ? "Nothing due today" : "All caught up"}
                  subtitle={overdueCount > 0 ? `You have ${overdueCount} overdue.` : "Nothing is due today."}
                  onPress={overdueCount > 0 ? openOverdue : openTodo}
                />
              ) : (
                todayTasks.map((task) => (
                  <TaskRow key={task.id} task={task} onPress={() => openTask(task)} />
                ))
              )}
            </ListState>
          </View>
        </Reveal>

        <Reveal index={4}>
          <View style={s.block}>
            <SectionHeader title="Upcoming deadlines" action="View All" onAction={openTodo} />
            <ListState loading={tasks.loading} error={tasks.error} onRetry={tasks.refetch}>
              {upcoming.length === 0 ? (
                <EmptyState icon="calendar-outline" title="No upcoming deadlines" message="Assignments and quizzes with due dates will show up here." />
              ) : (
                upcoming.map((task) => (
                  <ListRow
                    key={task.id}
                    icon={task.kind === "quiz" ? "help-circle-outline" : "document-text-outline"}
                    title={task.title}
                    subtitle={`${task.classCode} · ${task.dueAt ? dueLabel(task.dueAt) : "No due date"}`}
                    onPress={openTodo}
                  />
                ))
              )}
            </ListState>
          </View>
        </Reveal>

        <Reveal index={5}>
          <View style={s.block}>
            <SectionHeader title="Continue Learning" action="View All" onAction={openCourses} />
            <ListState loading={classes.loading} error={classes.error} onRetry={classes.refetch}>
              {continueLearning.length === 0 ? (
                <EmptyState icon="school-outline" title="No courses yet" message="Join a class with a code from your instructor to start learning." />
              ) : (
                continueLearning.map((c) => <ClassCard key={c.id} item={c} onPress={() => openClass(c.id)} />)
              )}
            </ListState>
          </View>
        </Reveal>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: "row", gap: SPACE.xs },
  actionsCard: { gap: SPACE.md },
  stats: { gap: SPACE.md },
  statRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.md },
  page: { gap: SPACE.xl },
  block: { gap: SPACE.md },
});
