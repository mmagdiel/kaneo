import type { ActivityType, GeneralActivity, Subtask } from "./schema";

/**
 * Return the canonical subtask list for an activity.
 *
 * - For `ActivityType` with `has_modality: true`, the caller MUST supply a
 *   `modality` id that exists in `modalities`. The corresponding subtasks
 *   are returned.
 * - For `ActivityType` with `has_modality: false`, the activity's top-level
 *   `subtasks` array is returned (the second argument is ignored).
 * - For `GeneralActivity`, returns `[]` — general activities are single-
 *   task creations handled outside this helper.
 *
 * Pure.
 */
export function getSubtaskList(
  activity: ActivityType | GeneralActivity,
  modality?: string,
): Subtask[] {
  // General activities have no subtasks — they are single-task creations.
  if (!("has_modality" in activity)) {
    return [];
  }

  if (activity.has_modality) {
    if (!modality) {
      throw new Error(
        `Activity "${activity.id}" has modalities; modality must be provided`,
      );
    }
    const m = activity.modalities?.[modality];
    if (!m) {
      throw new Error(
        `Activity "${activity.id}" has no modality "${modality}"`,
      );
    }
    return m.subtasks;
  }

  return activity.subtasks ?? [];
}
