import { matchesTab, tasksForTab } from "@/features/student/logic/task-filters";
import type { Task } from "@/features/student/types/student";

const HOUR = 3_600_000;
const task = (id: string, hoursFromNow: number, over: Partial<Task> = {}): Task => ({
  id,
  kind: "assignment",
  classId: "c1",
  classCode: "IT 1",
  refId: id,
  title: id,
  dueAt: new Date(Date.now() + hoursFromNow * HOUR).toISOString(),
  done: false,
  submitted: false,
  ...over,
});

describe("task tabs", () => {
  it("puts overdue items in Overdue only", () => {
    const late = task("late", -30);
    expect(matchesTab(late, "Overdue")).toBe(true);
    expect(matchesTab(late, "Today")).toBe(false);
    expect(matchesTab(late, "Upcoming")).toBe(false);
  });

  it("splits the current day at the due time", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 5, 15, 12, 0));
    const earlier = task("earlier", -1);
    const later = task("later", 1);
    expect(matchesTab(earlier, "Today")).toBe(false);
    expect(matchesTab(earlier, "Overdue")).toBe(true);
    expect(matchesTab(later, "Today")).toBe(true);
    expect(matchesTab(later, "Overdue")).toBe(false);
    jest.useRealTimers();
  });

  it("moves finished work to Done only", () => {
    const done = task("d", 5, { done: true });
    expect(matchesTab(done, "Done")).toBe(true);
    expect(matchesTab(done, "Today")).toBe(false);
  });

  it("treats far-future work as Upcoming", () => {
    expect(matchesTab(task("f", 24 * 10), "Upcoming")).toBe(true);
  });

  it("All shows every task regardless of state", () => {
    expect(matchesTab(task("late", -30), "All")).toBe(true);
    expect(matchesTab(task("d", 5, { done: true }), "All")).toBe(true);
    expect(matchesTab(task("f", 24 * 10), "All")).toBe(true);
  });
});

describe("tasksForTab", () => {
  const list = [task("b", 100), task("a", 50, { kind: "quiz", classId: "c2" }), task("c", 200)];

  it("keeps only the bucket's tasks, soonest due first", () => {
    expect(tasksForTab(list, "Upcoming").map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("excludes tasks of another bucket", () => {
    expect(tasksForTab(list, "Done")).toHaveLength(0);
  });
});
