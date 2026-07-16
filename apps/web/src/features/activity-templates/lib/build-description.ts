import type { Subtask } from "./schema";

/**
 * Build the markdown list that becomes the subtask's task description.
 *
 * Format:
 *   - Activity: <activityName>
 *   - Role: <role>
 *   - Duration: <duration_days> day(s)
 *   - (only if client_must_approve) Requires client approval
 *   - (only if client_must_submit) Requires client submission
 *   - (only if blocks[] non-empty) Blocks: <id1>, <id2>, ...
 *   - Hash: #<HASH>   (or `Hash: (none)` if `hash` is empty)
 *
 * Pure.
 */
export function buildSubtaskDescription(
  subtask: Subtask,
  activityName: string,
  hash: string,
): string {
  const lines: string[] = [];

  lines.push(`Activity: ${activityName}`);
  lines.push(`- Role: ${subtask.role}`);
  lines.push(`- Duration: ${subtask.duration_days} day(s)`);

  if (subtask.client_must_approve) {
    lines.push("- Requires client approval");
  }

  if (subtask.client_must_submit) {
    lines.push("- Requires client submission");
  }

  if (subtask.blocks && subtask.blocks.length > 0) {
    lines.push(`- Blocks: ${subtask.blocks.join(", ")}`);
  }

  lines.push(`Hash: ${hash ? `#${hash}` : "(none)"}`);

  return lines.join("\n");
}
