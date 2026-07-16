/**
 * Typed view of `activity-templates.json`.
 *
 * The JSON file is the source of truth for activity / subtask / role data.
 * This module re-exports the relevant subset of types so library code can
 * typecheck against the same shape without redefining it.
 */

import activityTemplatesJson from "@/assets/activity-templates.json";

export type Subtask = {
  id: string;
  name: string;
  role: string;
  duration_days: number;
  client_must_approve?: boolean;
  client_must_submit?: boolean;
  role_overridable?: string[];
  blocks?: string[];
  is_content_placeholder?: boolean;
};

export type Modality = {
  label: string;
  subtasks: Subtask[];
};

export type ActivityType = {
  id: string;
  name: string;
  icon: string;
  hash_prefix: string;
  kaneo_label_color: string;
  default_priority: "urgent" | "high" | "medium" | "low" | "no-priority";
  has_modality: boolean;
  modalities?: Record<string, Modality>;
  subtasks?: Subtask[];
  generates_content?: boolean;
  generates_content_note?: string;
};

export type GeneralActivity = {
  id: string;
  name: string;
  icon: string;
  hash_prefix: string;
  kaneo_label_color: string;
  recurrence: string[];
  recurring: boolean;
  deliverable: string;
  role: string;
  default_priority: "urgent" | "high" | "medium" | "low" | "no-priority";
  duration_days: number;
};

export type TeamMember = {
  name: string;
  kaneo_user_id: string;
  desc: string;
};

export type TeamMap = Record<string, TeamMember>;

export type ActivityTemplates = {
  version: string;
  meta: Record<string, unknown>;
  spring_period: "weekly" | "monthly";
  overloaded_warning: number;
  overloaded_danger: number;
  team: TeamMap;
  columns: Record<string, string>;
  activity_types: ActivityType[];
  general_activities: GeneralActivity[];
};

// The JSON is typed via a typed import; the file is shipped under
// `apps/web/src/assets/activity-templates.json` and is the single source of
// truth for the runtime shape. We export the parsed value as `templates` for
// callers that just need the data without re-importing.
export const activityTemplates: ActivityTemplates =
  activityTemplatesJson as ActivityTemplates;
