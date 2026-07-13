import { describe, expect, it } from "vitest";
import type Task from "@/types/task";
import {
  aggregatedRelease,
  aggregatedWorkload,
  classifyClient,
  classifyColumn,
  classifyTask,
  healthTokenFor,
  resolveAssignee,
  resolveSpringPeriod,
  type TemplatesSubset,
  workloadHealthToken,
} from "./delay-detection";
import { HEALTH_CRIT, HEALTH_OK, HEALTH_WARN } from "./health-tokens";

const templates: TemplatesSubset = {
  spring_period: "weekly",
  overloaded_warning: 4,
  overloaded_danger: 6,
  team: {
    "follow-up_interno": {
      name: "Magdiel",
      kaneo_user_id: "M-1",
      desc: "Internal monitoring",
    },
    recording: {
      name: "Johan",
      kaneo_user_id: "M-2",
      desc: "Recordings",
    },
  },
};

function buildTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Sample task",
    number: 1,
    description: null,
    status: "todo",
    priority: null,
    startDate: null,
    dueDate: null,
    position: 0,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    userId: null,
    assigneeId: null,
    assigneeName: null,
    assigneeImage: null,
    projectId: "p1",
    columnId: null,
    labels: [],
    ...overrides,
  } as Task;
}

describe("resolveSpringPeriod", () => {
  it("returns Monday..Sunday for a weekly period", () => {
    // Wednesday July 8, 2026.
    const { start, end } = resolveSpringPeriod(
      new Date(2026, 6, 8, 14, 30, 0),
      "weekly",
    );

    expect(start.getDay()).toBe(1); // Monday.
    expect(start.getDate()).toBe(6);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);

    expect(end.getDay()).toBe(0); // Sunday.
    expect(end.getDate()).toBe(12);
    expect(end.getHours()).toBe(23);
    expect(end.getMinutes()).toBe(59);
  });

  it("returns the full month for a monthly period", () => {
    const { start, end } = resolveSpringPeriod(
      new Date(2026, 6, 8, 12, 0, 0),
      "monthly",
    );

    expect(start.getMonth()).toBe(6); // July.
    expect(start.getDate()).toBe(1);
    expect(start.getHours()).toBe(0);

    expect(end.getMonth()).toBe(6);
    expect(end.getDate()).toBe(31); // July has 31 days.
    expect(end.getHours()).toBe(23);
  });

  it("clamps month-end when the last day is Feb 28 in a non-leap year", () => {
    const { end } = resolveSpringPeriod(
      new Date(2025, 1, 10, 12, 0, 0),
      "monthly",
    );
    expect(end.getMonth()).toBe(1);
    expect(end.getDate()).toBe(28);
  });
});

describe("resolveAssignee", () => {
  it("returns the task's userId when set", () => {
    expect(resolveAssignee({ userId: "abc123" }, templates)).toBe("abc123");
  });

  it("falls back to follow-up_interno from templates when missing", () => {
    expect(
      resolveAssignee(
        { userId: null },
        {
          ...templates,
          team: {
            "follow-up_interno": {
              name: "Magdiel",
              kaneo_user_id: "M-1",
              desc: "Internal monitoring",
            },
          },
        },
      ),
    ).toBe("M-1");
  });

  it("returns null when no assignee and no fallback configured", () => {
    expect(
      resolveAssignee(
        { userId: null },
        {
          ...templates,
          team: {},
        },
      ),
    ).toBeNull();
  });
});

describe("classifyColumn", () => {
  it("returns 'progress' for in_progress", () => {
    expect(classifyColumn("in_progress")).toBe("progress");
  });

  it("returns 'block' for the Spanish synonym 'Bloqueado'", () => {
    expect(classifyColumn("Bloqueado")).toBe("block");
  });

  it("returns 'review' for client_review", () => {
    expect(classifyColumn("client_review")).toBe("review");
  });

  it("returns 'review' for a Spanish 'cliente' slug", () => {
    expect(classifyColumn("cliente-aprobacion")).toBe("review");
  });

  it("returns 'unknown' for an unrecognized slug", () => {
    expect(classifyColumn("archived")).toBe("unknown");
  });

  it("lets 'review' win over 'progress' when both substrings are present", () => {
    expect(classifyColumn("client_review_progress")).toBe("review");
  });

  it("matches 'done' via the substring 'done'", () => {
    expect(classifyColumn("done")).toBe("done");
    expect(classifyColumn("task_completed")).toBe("done");
    expect(classifyColumn("terminado")).toBe("done");
  });
});

describe("classifyTask", () => {
  const now = new Date("2026-07-08T12:00:00.000Z");
  const period = resolveSpringPeriod(now, "weekly");
  const ctx = {
    now,
    isFinalColumnIds: new Set<string>(),
    implicitDueDate: period.end,
  };

  it("returns delayed when due date is past and the column is not isFinal", () => {
    const task = buildTask({
      dueDate: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      status: "in_progress",
    });
    expect(classifyTask(task, ctx).status).toBe("delayed");
  });

  it("returns on_time when the past-due task is in the project's isFinal column", () => {
    const task = buildTask({
      dueDate: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      status: "done",
      columnId: "col-final",
    });
    expect(
      classifyTask(task, { ...ctx, isFinalColumnIds: new Set(["col-final"]) })
        .status,
    ).toBe("on_time");
  });

  it("returns at_risk when stuck in a review-classified column for >24h", () => {
    const task = buildTask({
      status: "cliente", // fuzzy-matches review.
      updatedAt: new Date(now.getTime() - 30 * 60 * 60 * 1000).toISOString(),
    });
    expect(classifyTask(task, ctx).status).toBe("at_risk");
  });

  it("returns at_risk when due in 12h and column fuzzy-matches todo", () => {
    const task = buildTask({
      status: "todo",
      dueDate: new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString(),
    });
    expect(classifyTask(task, ctx).status).toBe("at_risk");
  });

  it("returns on_time for an in-progress task with a far-future due date", () => {
    const task = buildTask({
      status: "in_progress",
      dueDate: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: now.toISOString(),
    });
    expect(classifyTask(task, ctx).status).toBe("on_time");
  });

  it("returns on_time for an unrecognized column (treats as neutral)", () => {
    const task = buildTask({ status: "archived" });
    expect(classifyTask(task, ctx).status).toBe("on_time");
  });

  it("excludes a brand-new task with no due date AND todo column as unknown-new-task", () => {
    const task = buildTask({
      status: "todo",
      dueDate: null,
      updatedAt: now.toISOString(),
    });
    const result = classifyTask(task, ctx);
    expect(result.status).toBe("on_time");
    expect(result.reason).toBe("unknown-new-task");
  });
});

describe("classifyClient", () => {
  const now = new Date("2026-07-08T12:00:00.000Z");
  const period = resolveSpringPeriod(now, "weekly");
  const ctx = {
    now,
    isFinalColumnIds: new Set<string>(),
    implicitDueDate: period.end,
  };

  it("returns the worst status across tasks", () => {
    const tasks = [
      buildTask({
        id: "a",
        dueDate: new Date(now.getTime() - 86400000).toISOString(),
        status: "in_progress",
      }),
      buildTask({
        id: "b",
        status: "cliente",
        updatedAt: new Date(now.getTime() - 30 * 3600000).toISOString(),
      }),
      buildTask({
        id: "c",
        status: "in_progress",
        dueDate: new Date(now.getTime() + 5 * 86400000).toISOString(),
        updatedAt: now.toISOString(),
      }),
      buildTask({
        id: "d",
        status: "in_progress",
        dueDate: new Date(now.getTime() + 6 * 86400000).toISOString(),
        updatedAt: now.toISOString(),
      }),
      buildTask({
        id: "e",
        status: "in_progress",
        dueDate: new Date(now.getTime() + 7 * 86400000).toISOString(),
        updatedAt: now.toISOString(),
      }),
    ];
    const result = classifyClient(tasks, ctx);
    expect(result.status).toBe("delayed");
    expect(result.summary).toEqual({
      delayed: 1,
      at_risk: 1,
      on_time: 3,
      total: 5,
    });
  });

  it("returns on_time when no tasks are delayed or at risk", () => {
    const tasks = [
      buildTask({
        id: "x",
        status: "in_progress",
        dueDate: new Date(now.getTime() + 7 * 86400000).toISOString(),
        updatedAt: now.toISOString(),
      }),
    ];
    const result = classifyClient(tasks, ctx);
    expect(result.status).toBe("on_time");
    expect(result.summary.on_time).toBe(1);
  });

  it("returns on_time with a zero summary when there are no tasks", () => {
    const result = classifyClient([], ctx);
    expect(result.status).toBe("on_time");
    expect(result.summary).toEqual({
      delayed: 0,
      at_risk: 0,
      on_time: 0,
      total: 0,
    });
  });
});

describe("aggregatedWorkload", () => {
  const period = {
    start: new Date(2026, 6, 6),
    end: new Date(2026, 6, 12, 23, 59, 59, 999),
  };
  const isFinalColumnIds = new Set<string>(["col-final"]);

  it("counts tasks per team member, applying the assignee fallback (no period filter)", () => {
    const tasks = [
      buildTask({ id: "a", userId: "M-2", dueDate: period.end.toISOString() }),
      buildTask({ id: "b", userId: null, dueDate: period.end.toISOString() }),
      buildTask({ id: "c", userId: null, dueDate: period.end.toISOString() }),
      buildTask({ id: "d", userId: "M-2", dueDate: period.end.toISOString() }),
    ];
    const result = aggregatedWorkload(
      tasks,
      templates,
      period,
      isFinalColumnIds,
    );
    const recording = result.find((entry) => entry.userId === "M-2");
    const internal = result.find((entry) => entry.userId === "M-1");

    expect(recording?.assignedCount).toBe(2);
    expect(internal?.assignedCount).toBe(2); // 2 unassigned via fallback.
    expect(recording?.completedCount).toBe(0);
    expect(internal?.completedCount).toBe(0);
  });

  it("counts tasks regardless of due date (no period filter on assignedCount)", () => {
    const tasks = [
      buildTask({
        id: "a",
        userId: "M-2",
        dueDate: new Date(2026, 7, 1).toISOString(),
      }),
      buildTask({
        id: "b",
        userId: "M-2",
        dueDate: new Date(2026, 5, 1).toISOString(),
      }),
    ];
    const result = aggregatedWorkload(
      tasks,
      templates,
      period,
      isFinalColumnIds,
    );
    expect(result.find((entry) => entry.userId === "M-2")?.assignedCount).toBe(
      2,
    );
  });

  it("counts completedCount only when the task is in an isFinal column and updatedAt is in the period", () => {
    const inPeriodUpdate = new Date(2026, 6, 10, 12, 0, 0).toISOString();
    const outOfPeriodUpdate = new Date(2026, 5, 1, 12, 0, 0).toISOString();

    const tasks = [
      // In isFinal, updated inside period → counted.
      buildTask({
        id: "a",
        userId: "M-2",
        columnId: "col-final",
        updatedAt: inPeriodUpdate,
      }),
      // In isFinal, updated outside period → NOT counted as completed.
      buildTask({
        id: "b",
        userId: "M-2",
        columnId: "col-final",
        updatedAt: outOfPeriodUpdate,
      }),
      // Not in isFinal → NOT counted as completed (but still assigned).
      buildTask({
        id: "c",
        userId: "M-2",
        columnId: "col-progress",
        updatedAt: inPeriodUpdate,
      }),
      // In isFinal, updated inside period, no updatedAt → NOT counted.
      buildTask({
        id: "d",
        userId: "M-2",
        columnId: "col-final",
        updatedAt: undefined,
      }),
      // Fallback assignee, completed inside period → counts for M-1.
      buildTask({
        id: "e",
        userId: null,
        columnId: "col-final",
        updatedAt: inPeriodUpdate,
      }),
    ];
    const result = aggregatedWorkload(
      tasks,
      templates,
      period,
      isFinalColumnIds,
    );
    const recording = result.find((entry) => entry.userId === "M-2");
    const internal = result.find((entry) => entry.userId === "M-1");

    expect(recording?.assignedCount).toBe(4); // a, b, c, d
    expect(recording?.completedCount).toBe(1); // only a

    expect(internal?.assignedCount).toBe(1); // e via fallback
    expect(internal?.completedCount).toBe(1); // e
  });

  it("flags a member at-or-above overloaded_danger as red", () => {
    expect(
      workloadHealthToken(7, {
        overloaded_warning: 4,
        overloaded_danger: 6,
      }),
    ).toBe(HEALTH_CRIT);
    expect(
      workloadHealthToken(4, {
        overloaded_warning: 4,
        overloaded_danger: 6,
      }),
    ).toBe(HEALTH_WARN);
    expect(
      workloadHealthToken(2, {
        overloaded_warning: 4,
        overloaded_danger: 6,
      }),
    ).toBe(HEALTH_OK);
  });
});

describe("aggregatedRelease", () => {
  const period = {
    start: new Date(2026, 6, 6),
    end: new Date(2026, 6, 12, 23, 59, 59, 999),
  };

  const baseCtx = {
    now: new Date(2026, 6, 8),
    period,
    clientNameByProjectId: new Map<string, string>([["p1", "Acme"]]),
    parseActivityHash: (_title: string) => null,
  };

  it("filters out tasks whose columnId is in isFinalColumnIds", () => {
    const tasks = [
      buildTask({
        id: "t1",
        columnId: "col-final",
        dueDate: period.end.toISOString(),
        status: "in_progress",
      }),
    ];
    const result = aggregatedRelease(tasks, baseCtx, new Set(["col-final"]));
    expect(result).toHaveLength(0);
  });

  it("includes a task in progress and assigns the Editing badge", () => {
    const tasks = [
      buildTask({
        id: "t1",
        columnId: "col-1",
        dueDate: period.end.toISOString(),
        status: "in_progress",
      }),
    ];
    const result = aggregatedRelease(tasks, baseCtx, new Set(["col-final"]));
    expect(result).toHaveLength(1);
    expect(result[0].badge).toBe("Editing");
  });

  it("excludes a task whose due date is outside the period", () => {
    const tasks = [
      buildTask({
        id: "t1",
        columnId: "col-1",
        dueDate: new Date(2026, 7, 1).toISOString(),
        status: "in_progress",
      }),
    ];
    const result = aggregatedRelease(tasks, baseCtx, new Set([]));
    expect(result).toHaveLength(0);
  });

  it("sorts releases by due date (most imminent first)", () => {
    const tasks = [
      buildTask({
        id: "late",
        columnId: "c1",
        dueDate: period.end.toISOString(),
        status: "in_progress",
      }),
      buildTask({
        id: "early",
        columnId: "c2",
        dueDate: new Date(2026, 6, 9).toISOString(),
        status: "in_progress",
      }),
    ];
    const result = aggregatedRelease(tasks, baseCtx, new Set([]));
    expect(result[0].taskId).toBe("early");
    expect(result[1].taskId).toBe("late");
  });

  it("returns Editing, Not Started, Reviewing badges for their respective columns", () => {
    const tasks = [
      buildTask({
        id: "a",
        columnId: "c",
        dueDate: period.end.toISOString(),
        status: "in_progress",
      }),
      buildTask({
        id: "b",
        columnId: "c",
        dueDate: period.end.toISOString(),
        status: "todo",
      }),
      buildTask({
        id: "c",
        columnId: "c",
        dueDate: period.end.toISOString(),
        status: "in_review",
      }),
    ];
    const result = aggregatedRelease(tasks, baseCtx, new Set([]));
    const badges = result.map((entry) => entry.badge).sort();
    expect(badges).toEqual(["Editing", "Not Started", "Reviewing"]);
  });
});

describe("healthTokenFor", () => {
  it("maps status to the brand palette", () => {
    expect(healthTokenFor("delayed")).toBe(HEALTH_CRIT);
    expect(healthTokenFor("at_risk")).toBe(HEALTH_WARN);
    expect(healthTokenFor("on_time")).toBe(HEALTH_OK);
  });
});
