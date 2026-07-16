import type { Subtask } from "./schema";

export type ComputeDueDatesResult = {
  dueDates: Date[];
  clampedSubtaskIds: string[];
};

/**
 * Compute due dates for each subtask by walking the subtask list BACKWARDS
 * from the publication date. Each subtask's `duration_days` is subtracted
 * in BUSINESS DAYS (Saturday and Sunday are skipped — matches the JSON's
 * `date_calculation_note`).
 *
 * The walker is pure: `now` is passed explicitly so the modal preview and
 * the bulk submit see the same dates. Each computed date is clamped to
 * `startOfDay(now)` — never earlier than today. Subtasks that would have
 * landed in the past are recorded in `clampedSubtaskIds` so the UI can
 * surface a warning.
 *
 * Pure: no React, no network, no internal `Date.now()`.
 */
export function computeSubtaskDueDates(
  subtasks: Subtask[],
  publicationDate: Date,
  now: Date,
): ComputeDueDatesResult {
  const today = startOfDay(now);

  if (subtasks.length === 0) {
    return { dueDates: [], clampedSubtaskIds: [] };
  }

  const dueDates: Date[] = new Array(subtasks.length);
  const clampedSubtaskIds: string[] = [];

  // Walk backwards: the LAST subtask (publication) sits at the publication
  // date. Each preceding subtask is `duration_days` business days earlier
  // than the one that comes after it.
  let cursor = startOfDay(publicationDate);
  dueDates[subtasks.length - 1] = cursor;

  for (let i = subtasks.length - 1; i > 0; i--) {
    const prev = subtasks[i - 1];
    const days = prev.duration_days;
    cursor = subtractBusinessDays(cursor, days);
    dueDates[i - 1] = cursor;
  }

  // Clamp every date to today; record which subtasks were clamped.
  for (let i = 0; i < dueDates.length; i++) {
    if (dueDates[i].getTime() < today.getTime()) {
      dueDates[i] = today;
      if (!clampedSubtaskIds.includes(subtasks[i].id)) {
        clampedSubtaskIds.push(subtasks[i].id);
      }
    }
  }

  return { dueDates, clampedSubtaskIds };
}

/**
 * Subtract `days` business days from `from`, walking backwards and
 * skipping Saturday and Sunday. Returns a new Date.
 *
 * `from` is not mutated.
 */
export function subtractBusinessDays(from: Date, days: number): Date {
  const result = new Date(from.getTime());
  let remaining = days;
  while (remaining > 0) {
    result.setDate(result.getDate() - 1);
    const dow = result.getDay();
    if (dow !== 0 && dow !== 6) {
      remaining -= 1;
    }
  }
  return result;
}

export function startOfDay(d: Date): Date {
  const r = new Date(d.getTime());
  r.setHours(0, 0, 0, 0);
  return r;
}
