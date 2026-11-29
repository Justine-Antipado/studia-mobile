// todo-screen.tsx — auto-generated checklist from the assignments and quizzes of the classes the
// student joined (the `student_tasks` view: posting a quiz or an activity creates the to-do by
// itself, G3). G4: no filter and no sort — the bucket dropdown is the only control and the list is
// always soonest due first.
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { AppList, FilterPillSheet, ListState, PageTitle, ProgressBar, type FilterGroup } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { SPACE } from "@/shared/constants/tokens";
import { useRouteEnum } from "@/core/logic/route-params";
import { TaskRow } from "@/features/student/components/task-row";
import { useTasks } from "@/features/student/hooks/use-tasks";
import { TASK_TABS, tasksForTab, type TaskTab } from "@/features/student/logic/task-filters";
import type { Task } from "@/features/student/types/student";

const FILTER_GROUPS: FilterGroup[] = [
  { key: "tab", title: "Show", options: TASK_TABS.map((t) => ({ value: t, label: t })) },
];
const DEFAULT_FILTERS = { tab: "All" };
/** Stable empty list: the loading / error / empty states are drawn by ListState below the rows. */
const NO_ROWS: Task[] = [];

const EMPTY_MESSAGE: Record<TaskTab, string> = {
  All: "Nothing here yet. Your instructors have not posted anything new.",
  Today: "Nothing due today. Check Upcoming for what is next.",
  Upcoming: "No upcoming work. Your instructors have not posted anything new.",
  Overdue: "Nothing overdue. Keep it up.",
  Done: "Nothing finished yet. Completed work moves here automatically.",
};

export default function StudentTodo() {
  const router = useSafeRouter();
  const { data, loading, error, refetch } = useTasks();
  // The filter lives in the URL so the Home stat cards can open To-do with it already applied.
  const [tab, setTab] = useRouteEnum("tab", TASK_TABS, "All");

  // Switching to another tab puts the filter back to the default. Opening a task also blurs this
  // screen but leaves To-do the selected tab, so the filter is still there on the way back.
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(
      () => () => {
        const state = navigation.getState();
        // navigation.setParams, not router.setParams: the router one would hit the newly focused tab.
        if (state && state.routes[state.index]?.name !== "todo") navigation.setParams({ tab: undefined } as never);
      },
      [navigation],
    ),
  );

  const tasks = useMemo(() => data ?? [], [data]);
  const doneCount = useMemo(() => tasks.filter((t) => t.done).length, [tasks]);
  const shown = useMemo(() => tasksForTab(tasks, tab), [tasks, tab]);

  const openTask = useCallback(
    (task: Task) =>
      router.push(
        task.kind === "assignment"
          ? { pathname: "/student/assignment-detail", params: { classId: task.classId, id: task.refId } }
          : task.done
            ? { pathname: "/student/quiz-result", params: { classId: task.classId, quizId: task.refId } }
            : { pathname: "/student/quiz-take", params: { classId: task.classId, quizId: task.refId } },
      ),
    [router],
  );

  const renderRow = useCallback(
    (task: Task) => (
      <TaskRow task={task} onPress={() => openTask(task)} />
    ),
    [openTask],
  );

  // The page chrome rides inside the list so the list itself starts at the top of the content
  // area: pull-to-refresh then comes from directly under the header, exactly like Home.
  const chrome = (
    <View style={s.chrome}>
      <PageTitle title="To-do" />
      <ProgressBar
        value={tasks.length ? doneCount / tasks.length : 0}
        label={`${doneCount}/${tasks.length} done`}
      />
      <FilterPillSheet
        groups={FILTER_GROUPS}
        value={{ tab }}
        defaults={DEFAULT_FILTERS}
        onApply={(next) => setTab(next.tab as TaskTab)}
      />
    </View>
  );

  return (
    <Screen
      role="student"
      scroll={false}
      tabScreen
      scope="student/todo"
      contentStyle={s.flush}
      refreshing={loading}
      onRefresh={refetch}
    >
      <AppList
        data={loading || error ? NO_ROWS : shown}
        renderRow={renderRow}
        header={chrome}
        footer={
          <ListState
            loading={loading}
            error={error}
            empty={!loading && shown.length === 0}
            onRetry={refetch}
            emptyIcon="checkmark-done-outline"
            emptyTitle="Nothing here"
            emptyMessage={EMPTY_MESSAGE[tab]}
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
