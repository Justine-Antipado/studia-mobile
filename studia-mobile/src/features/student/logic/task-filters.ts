// task-filters.ts — pure filtering/sorting for the To-do list (and the Home stat cards), so both
// screens agree on the buckets. Open work is in exactly one of Today (due on the current day and
// not past its time yet), Upcoming, or Overdue.
import { isOverdue } from "@/features/student/logic/format";
import type { Task } from "@/features/student/types/student";

export const TASK_TABS = ["All", "Today", "Upcoming", "Overdue", "Done"] as const;
export type TaskTab = (typeof TASK_TABS)[number];

// G4: the sort / kind / class filter is gone. The five buckets are the only choice left and the
// order is always "soonest due first", which is what a to-do list is for.
export const isDueToday = (iso: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString();
const late = (iso: string | null) => !!iso && isOverdue(iso);

export function matchesTab(task: Task, tab: TaskTab): boolean {
  if (tab === "All") return true;
  if (tab === "Done") return task.done;
  if (task.done) return false;
  if (tab === "Overdue") return late(task.dueAt);
  if (tab === "Today") return isDueToday(task.dueAt) && !late(task.dueAt);
  return !late(task.dueAt) && !isDueToday(task.dueAt);
}

/** The tasks of one bucket, soonest due first. */
export function tasksForTab(tasks: Task[], tab: TaskTab): Task[] {
  return tasks.filter((t) => matchesTab(t, tab)).sort((a, b) => (a.dueAt ?? "\uffff").localeCompare(b.dueAt ?? "\uffff"));
}
