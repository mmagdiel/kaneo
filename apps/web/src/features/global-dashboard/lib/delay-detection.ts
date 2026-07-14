import type Task from "@/types/task";
import {
  HEALTH_CRIT,
  HEALTH_OK,
  HEALTH_WARN,
  type HealthToken,
} from "./health-tokens";

const HOUR_IN_MS = 60 * 60 * 1000;
const DAY_IN_MS = 24 * HOUR_IN_MS;

export type SpringPeriodKind = "weekly" | "monthly";

export type SpringPeriod = {
  start: Date;
  end: Date;
};

export type TaskStatus = "on_time" | "at_risk" | "delayed";
export type ColumnRole =
  | "todo"
  | "progress"
  | "review"
  | "block"
  | "done"
  | "unknown";

export type ClassifyTaskContext = {
  now: Date;
  isFinalColumnIds: ReadonlySet<string>;
};

export type TeamMember = {
  name: string;
  kaneo_user_id: string;
  desc: string;
};

export type TemplatesSubset = {
  spring_period: SpringPeriodKind;
  overloaded_warning: number;
  overloaded_danger: number;
  team: Record<string, TeamMember>;
};

export type ClientSummary = {
  delayed: number;
  at_risk: number;
  on_time: number;
  total: number;
};

export type ClassifyClientResult = {
  status: TaskStatus;
  summary: ClientSummary;
};

export type WorkloadEntry = {
  userId: string;
  name: string;
  description: string;
  assignedCount: number;
  completedCount: number;
};

export type ReleaseBadge = "Not Started" | "Editing" | "Reviewing";

export type ReleaseEntry = {
  taskId: string;
  projectId: string;
  clientName: string;
  activityHash: string | null;
  dueDate: Date;
  badge: ReleaseBadge | null;
  task: Task;
};

export type AggregatedReleaseContext = {
  now: Date;
  period: SpringPeriod;
  clientNameByProjectId: ReadonlyMap<string, string>;
  parseActivityHash: (title: string) => string | null;
};

export type ClassifyTaskExtendedContext = ClassifyTaskContext & {
  implicitDueDate: Date;
};

/**
 * Resolve the current `spring_period` window.
 *
 * Weekly: Monday 00:00:00 (local) through Sunday 23:59:59.999 (local).
 * Monthly: first day 00:00:00 (local) through last day 23:59:59.999 (local).
 *
 * The returned `end` is the implicit delivery date for tasks without an
 * explicit `dueDate`.
 */
export function resolveSpringPeriod(
  date: Date,
  period: SpringPeriodKind,
): SpringPeriod {
  if (period === "monthly") {
    const start = new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(
      date.getFullYear(),
      date.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
    return { start, end };
  }

  // Weekly: Monday is day 1, Sunday is day 0 (or 7).
  const dayOfWeek = date.getDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - daysSinceMonday);

  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  end.setMilliseconds(end.getMilliseconds() - 1);

  return { start, end };
}

/**
 * Resolve the effective assignee for a task.
 *
 * When the task has no `userId`, fall back to the
 * `templates.team.follow-up_interno.kaneo_user_id` value so the workload
 * view does not silently drop unassigned tasks.
 *
 * If the fallback role is missing from the templates, returns `null` so the
 * caller can decide how to surface it.
 */
export function resolveAssignee(
  task: Pick<Task, "userId">,
  templates: TemplatesSubset,
): string | null {
  if (task.userId) return task.userId;
  const fallback = templates.team["follow-up_interno"]?.kaneo_user_id;
  return fallback ?? null;
}

/**
 * Fuzzy-match a column slug or name to a canonical role.
 *
 * Lower-cases the input and tests for substring matches in this priority
 * order (first hit wins). Each role has multiple alternative substrings so
 * the matcher can cover both English and Spanish labels (e.g. `in_block`
 * and `bloqueado` both classify as `block`).
 *
 * 1. `review`   — in_review, client_review, revision, revisar, revisión, cliente, ...
 * 2. `block`    — in_block, blocked, bloqueado, ...
 * 3. `progress` — in_progress, in-progress, doing, ...
 * 4. `todo`     — todo, to_do, to-do, pending, ...
 * 5. `done`     — done, completed, terminado, shipped, ...
 *
 * Anything else returns `unknown`. The matcher is best-effort: an
 * unrecognized slug falls into `unknown` and the rest of the dashboard
 * treats the task as neutral.
 *
 * Pure: no React, no network, no `Date.now()`.
 */
export function classifyColumn(slugOrName: string): ColumnRole {
  const normalized = (slugOrName ?? "").toLowerCase();
  const rules: Array<[ColumnRole, string[]]> = [
    ["review", ["review", "revis", "cliente"]],
    ["block", ["block", "bloq"]],
    ["progress", ["progress", "doing"]],
    ["todo", ["todo", "pending"]],
    ["done", ["done", "complet", "terminado", "shipp"]],
  ];
  for (const [role, keywords] of rules) {
    if (keywords.some((keyword) => normalized.includes(keyword))) return role;
  }
  return "unknown";
}

/**
 * Whether a task has no due date AND is still parked in a `todo` column.
 *
 * Per the spec, such tasks MUST be excluded from the dashboard as
 * `unknown` — counting a brand-new, untouched task as already late on day
 * one would misclassify every empty project.
 */
function isUntouchedNewTask(task: Task): boolean {
  return !task.dueDate && classifyColumn(task.status ?? "") === "todo";
}

/**
 * Classify a single task as `on_time`, `at_risk`, or `delayed`.
 *
 * Rules (in priority order):
 *
 * 1. If the task has no `dueDate` AND is still in a `todo` column, return
 *    `on_time` with reason `unknown-new-task`. Callers MUST filter these
 *    out of the dashboard.
 * 2. If the task's explicit `dueDate` is in the past AND its `columnId` is
 *    NOT in `ctx.isFinalColumnIds`, return `delayed`.
 * 3. If `classifyColumn(task.status)` returns `review` or `block` AND the
 *    task's `updatedAt` is more than 24 hours before `ctx.now`, return
 *    `at_risk`.
 * 4. If `classifyColumn(task.status)` returns `todo` or `progress` AND the
 *    effective due date is within 24 hours of `ctx.now`, return `at_risk`.
 * 5. Otherwise return `on_time`.
 *
 * Pure: no React, no network, no `Date.now()`.
 */
export function classifyTask(
  task: Task,
  ctx: ClassifyTaskExtendedContext,
): { status: TaskStatus; reason: string } {
  if (isUntouchedNewTask(task)) {
    return { status: "on_time", reason: "unknown-new-task" };
  }

  const columnRole = classifyColumn(task.status ?? "");
  const effectiveDueDate = task.dueDate
    ? new Date(task.dueDate)
    : ctx.implicitDueDate;

  // Rule 2: delayed (explicit past due, not released yet). Tasks without
  // an explicit dueDate are never delayed — their implicit delivery date
  // is the end of the current period, which by definition is in the future.
  if (
    task.dueDate &&
    effectiveDueDate.getTime() < ctx.now.getTime() &&
    !(task.columnId && ctx.isFinalColumnIds.has(task.columnId))
  ) {
    return { status: "delayed", reason: "due date passed and not in isFinal" };
  }

  const updatedAt = task.updatedAt ? new Date(task.updatedAt) : null;
  const isStaleInReviewOrBlock =
    (columnRole === "review" || columnRole === "block") &&
    updatedAt !== null &&
    ctx.now.getTime() - updatedAt.getTime() > DAY_IN_MS;

  const isApproachingDue =
    (columnRole === "todo" || columnRole === "progress") &&
    effectiveDueDate.getTime() - ctx.now.getTime() <= DAY_IN_MS &&
    effectiveDueDate.getTime() - ctx.now.getTime() >= -DAY_IN_MS;

  if (isStaleInReviewOrBlock) {
    return {
      status: "at_risk",
      reason: `stuck in ${columnRole} for more than 24h`,
    };
  }
  if (isApproachingDue) {
    return {
      status: "at_risk",
      reason: `due within 24h while in ${columnRole}`,
    };
  }

  return { status: "on_time", reason: "no risk signal" };
}

/**
 * Aggregate task health up to the client (project) level.
 *
 * Worst-of: `delayed > at_risk > on_time`. An empty task list yields
 * `on_time` with a zeroed summary so the dashboard can render the client
 * without special-casing.
 *
 * Tasks that `classifyTask` flags as `unknown-new-task` are excluded from
 * the rollup so a fresh project never inflates its totals.
 */
export function classifyClient(
  tasks: Task[],
  ctx: ClassifyTaskExtendedContext,
): ClassifyClientResult {
  const summary: ClientSummary = {
    delayed: 0,
    at_risk: 0,
    on_time: 0,
    total: 0,
  };

  let status: TaskStatus = "on_time";

  for (const task of tasks) {
    if (isUntouchedNewTask(task)) continue;

    const { status: taskStatus } = classifyTask(task, ctx);
    summary.total += 1;
    summary[taskStatus] += 1;
    if (taskStatus === "delayed") status = "delayed";
    else if (taskStatus === "at_risk" && status !== "delayed") {
      status = "at_risk";
    }
  }

  return { status, summary };
}

function cleanText(text: string): string {
  return text.replace(/_/g, " ");
}

const wordCapitalize = (value: string): string =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value;

/**
 * Build the per-team-member workload view.
 *
 * Returns one entry per team member with two counts:
 *
 * - `assignedCount`: every task whose effective assignee (after the
 *   `resolveAssignee` fallback) is the member, regardless of due date —
 *   this is the current workload snapshot.
 * - `completedCount`: subset of those tasks that have been **completed
 *   this period** — i.e. moved into one of the project's `isFinal`
 *   columns (`isFinalColumnIds`) AND whose `updatedAt` falls inside the
 *   period. We use `updatedAt` as a proxy for the completion timestamp
 *   because the schema does not expose a dedicated `completedAt`.
 *
 * `isFinalColumnIds` is the union of every project's final column ids;
 * the caller builds it because the function itself is project-agnostic.
 */
export function aggregatedWorkload(
  tasks: Task[],
  templates: TemplatesSubset,
  period: SpringPeriod,
  isFinalColumnIds: ReadonlySet<string>,
): WorkloadEntry[] {
  const assigned = new Map<string, number>();
  const completed = new Map<string, number>();

  for (const task of tasks) {
    const assignee = resolveAssignee(task, templates);
    if (!assignee) continue;

    assigned.set(assignee, (assigned.get(assignee) ?? 0) + 1);

    if (
      task.columnId &&
      isFinalColumnIds.has(task.columnId) &&
      task.updatedAt
    ) {
      const updatedAt = new Date(task.updatedAt).getTime();
      if (
        updatedAt >= period.start.getTime() &&
        updatedAt <= period.end.getTime()
      ) {
        completed.set(assignee, (completed.get(assignee) ?? 0) + 1);
      }
    }
  }

  return Object.entries(templates.team).map(([roleKey, member]) => ({
    userId: member.kaneo_user_id,
    name: member.name,
    description: `${member.desc} (${wordCapitalize(cleanText(roleKey))})`,
    assignedCount: assigned.get(member.kaneo_user_id) ?? 0,
    completedCount: completed.get(member.kaneo_user_id) ?? 0,
  }));
}

/**
 * Build the "Releases This Week" list.
 *
 * Filters tasks to those whose effective due date falls inside the current
 * `spring_period` AND whose `columnId` is NOT in `isFinalColumnIds`. Each
 * entry carries a `badge` derived from the column role:
 *
 * - `Not Started` when `classifyColumn(task.status) === 'todo'`
 * - `Editing` when `classifyColumn(task.status) === 'progress'`
 * - `Reviewing` when `classifyColumn(task.status)` is `review` or `block`
 * - `null` for any other role (e.g. `done`, `unknown`) — surfaces a
 *   classification miss rather than papering over it.
 */
export function aggregatedRelease(
  tasks: Task[],
  ctx: AggregatedReleaseContext,
  isFinalColumnIds: ReadonlySet<string>,
): ReleaseEntry[] {
  const releases: ReleaseEntry[] = [];

  for (const task of tasks) {
    if (task.columnId && isFinalColumnIds.has(task.columnId)) continue;
    if (isUntouchedNewTask(task)) continue;

    const effectiveDueDate = task.dueDate
      ? new Date(task.dueDate)
      : ctx.period.end;
    if (effectiveDueDate.getTime() < ctx.period.start.getTime()) continue;
    if (effectiveDueDate.getTime() > ctx.period.end.getTime()) continue;

    const columnRole = classifyColumn(task.status ?? "");
    let badge: ReleaseBadge | null;
    if (columnRole === "todo") badge = "Not Started";
    else if (columnRole === "progress") badge = "Editing";
    else if (columnRole === "review" || columnRole === "block") {
      badge = "Reviewing";
    } else {
      badge = null;
    }

    releases.push({
      taskId: task.id,
      projectId: task.projectId,
      clientName: ctx.clientNameByProjectId.get(task.projectId) ?? "—",
      activityHash: ctx.parseActivityHash(task.title ?? ""),
      dueDate: effectiveDueDate,
      badge,
      task,
    });
  }

  // Most imminent first.
  releases.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  return releases;
}

/**
 * Map a `TaskStatus` to its brand palette token. Centralized so call sites
 * don't reimplement the lookup.
 */
export function healthTokenFor(status: TaskStatus): HealthToken {
  switch (status) {
    case "delayed":
      return HEALTH_CRIT;
    case "at_risk":
      return HEALTH_WARN;
    case "on_time":
      return HEALTH_OK;
  }
}

/**
 * Map a workload count to its brand palette token using the configured
 * thresholds. `overloaded_warning <= count < overloaded_danger` is amber;
 * `count >= overloaded_danger` is red.
 */
export function workloadHealthToken(
  count: number,
  templates: Pick<TemplatesSubset, "overloaded_warning" | "overloaded_danger">,
): HealthToken {
  if (count < templates.overloaded_danger) return HEALTH_CRIT;
  if (count < templates.overloaded_warning) return HEALTH_WARN;
  return HEALTH_OK;
}

export { HEALTH_CRIT, HEALTH_OK, HEALTH_WARN };
