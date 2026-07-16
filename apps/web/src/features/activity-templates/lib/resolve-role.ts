import type { TeamMap } from "./schema";

export class MissingFollowUpError extends Error {
  constructor() {
    super(
      "activity-templates.team is missing a `follow_up` member; cannot resolve fallback role",
    );
    this.name = "MissingFollowUpError";
  }
}

/**
 * Resolve a subtask role to a Kaneo user id using a strict precedence:
 *
 *   1. `client_rel` is a semantic alias for the `community` team member
 *      (Yenifer — Customer communication). Most templates use
 *      `role: "client_rel"` for client-relations subtasks (revision,
 *      follow-up, …) but the `team` map has no `client_rel` key.
 *   2. Otherwise, exact match against a team member key.
 *   3. Otherwise, the `follow_up` member as the generic fallback.
 *
 * Throws `MissingFollowUpError` if (1) and (2) miss and (3) has no
 * `follow_up` member to fall back to — this is a hard configuration error.
 *
 * Pure.
 */
export function resolveRoleToUserId(role: string, team: TeamMap): string {
  if (role === "client_rel") {
    const community = team.community;
    if (community) return community.kaneo_user_id;
  }

  const direct = team[role];
  if (direct) return direct.kaneo_user_id;

  const followUp = team.follow_up;
  if (!followUp) {
    throw new MissingFollowUpError();
  }
  return followUp.kaneo_user_id;
}
