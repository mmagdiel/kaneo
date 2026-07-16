import { buildSubtaskDescription } from "@/features/activity-templates/lib/build-description";
import { computeSubtaskDueDates } from "@/features/activity-templates/lib/compute-due-dates";
import { getSubtaskList } from "@/features/activity-templates/lib/get-subtask-list";
import { resolveRoleToUserId } from "@/features/activity-templates/lib/resolve-role";
import type {
  ActivityTemplates,
  ActivityType,
  GeneralActivity,
} from "@/features/activity-templates/lib/schema";

import type { BulkTaskPayload } from "@/fetchers/task/create-tasks-bulk";

export type ExpandActivityInput = {
  templates: ActivityTemplates;
  activity: ActivityType | GeneralActivity;
  modality?: string;
  activityName: string;
  operatorName: string;
  publicationDate: Date;
  now: Date;
};

export type ExpandActivityResult = {
  tasks: BulkTaskPayload[];
  clampedSubtaskIds: string[];
};

/**
 * Expand an activity template (plus the operator's name and publication
 * date) into one BulkTaskPayload per subtask. Each subtask is named
 * "<activity name> - <operator name> - <subtask name>", assigned to the
 * team member for the subtask's `role`, given a description produced by
 * `buildSubtaskDescription`, and assigned a due date from
 * `computeSubtaskDueDates`.
 *
 * The caller supplies the project's canonical ToDo column id once; the
 * expanded payload omits `status` (the controller re-resolves the column
 * id server-side from the slug).
 *
 * Pure.
 */
export function expandActivity(
  input: ExpandActivityInput,
): ExpandActivityResult {
  const {
    templates,
    activity,
    modality,
    activityName,
    operatorName,
    publicationDate,
    now,
  } = input;

  const subtasks = getSubtaskList(activity, modality);

  const hashPrefix = "hash_prefix" in activity ? activity.hash_prefix : "";
  const defaultPriority = activity.default_priority;

  // General activities: single task, no subtask chain. Clamp to today.
  if (subtasks.length === 0 && !("has_modality" in activity)) {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const clamped =
      publicationDate.getTime() < today.getTime() ? today : publicationDate;
    return {
      tasks: [
        {
          title: `${activityName} - ${operatorName}`,
          description: `Activity: ${activityName}\n- Role: ${activity.role}\n- Duration: ${activity.duration_days} day(s)\nHash: ${hashPrefix ? `#${hashPrefix}` : "(none)"}`,
          userId: resolveRoleToUserId(activity.role, templates.team),
          priority: defaultPriority,
          dueDate: clamped.toISOString(),
        },
      ],
      clampedSubtaskIds: [],
    };
  }

  const { dueDates, clampedSubtaskIds } = computeSubtaskDueDates(
    subtasks,
    publicationDate,
    now,
  );

  const tasks: BulkTaskPayload[] = subtasks.map((subtask, index) => ({
    title: `${activityName} - ${operatorName} - ${subtask.name}`,
    description: buildSubtaskDescription(subtask, activityName, hashPrefix),
    userId: resolveRoleToUserId(subtask.role, templates.team),
    priority: defaultPriority,
    dueDate: dueDates[index].toISOString(),
  }));

  return { tasks, clampedSubtaskIds };
}
