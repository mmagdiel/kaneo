## ADDED Requirements

### Requirement: Activity template schema

The system MUST expose a typed view of `activity-templates.json` that splits the document into `activity_types` (multi-step activities) and `general_activities` (single-task activities). Each `activity_type` MUST expose, at minimum:

- `id`, `name`, `icon`, `hash_prefix`, `default_priority`.
- `has_modality: boolean`.
- If `has_modality` is `true`, a `modalities` map keyed by modality id (e.g. `on_site`, `distance`) where each value has a `label` and a `subtasks[]` array.
- If `has_modality` is `false`, a top-level `subtasks[]` array.
- Each subtask MUST expose `id`, `name`, `role`, `duration_days`, optional `client_must_approve`, optional `client_must_submit`, optional `role_overridable`, optional `blocks`, optional `is_content_placeholder`.

Each `general_activity` MUST expose `id`, `name`, `icon`, `hash_prefix`, `recurrence`, `recurring`, `role`, `default_priority`, `duration_days`.

The library MUST be pure: no network, no React, no `Date.now()`.

#### Scenario: Activity with modality exposes two lists
- **WHEN** the operator reads the `reel` activity type
- **THEN** `getSubtaskList(reel, "on_site")` returns 9 subtasks in the on-site order, and `getSubtaskList(reel, "distance")` returns 8 subtasks in the distance order.

#### Scenario: Activity without modality exposes one list
- **WHEN** the operator reads the `web_article` activity type
- **THEN** `getSubtaskList(web_article)` returns 6 subtasks and `getSubtaskList(web_article, anything)` returns the same 6 subtasks regardless of the second argument.

#### Scenario: General activity has no subtasks
- **WHEN** the operator reads the `organic_report` general activity
- **THEN** `getSubtaskList(organic_report)` returns an empty array and the activity is treated as a single-task creation with its own `duration_days`.

### Requirement: Role to user id resolution

The library MUST provide `resolveRoleToUserId(role: string, team: TeamMap): string` that resolves a role to a `kaneo_user_id` using this precedence:

1. If `role === "client_rel"`, return the `kaneo_user_id` of the `community` team member (Yenifer — Customer communication). This is a semantic alias, not a missing-key case.
2. Otherwise, return the `kaneo_user_id` of the team member whose key in `activity-templates.team` matches `role` exactly.
3. If neither (1) nor (2) resolves, return the `kaneo_user_id` of the `follow_up` member as the generic fallback. The caller MUST treat the result as a soft warning, not an error.

#### Scenario: Known role resolves directly
- **WHEN** `role = "creative"` and the team contains `creative: { kaneo_user_id: "X" }`
- **THEN** `resolveRoleToUserId("creative", team)` returns `"X"`.

#### Scenario: client_rel maps to community
- **WHEN** `role = "client_rel"` and the team contains `community: { kaneo_user_id: "Y" }` and no `client_rel` member
- **THEN** `resolveRoleToUserId("client_rel", team)` returns `"Y"` (the `community` id), NOT the `follow_up` fallback.

#### Scenario: Unknown role falls back to follow_up
- **WHEN** `role = "junior_edition"` and the team has no `junior_edition` member (and no special-case mapping)
- **THEN** `resolveRoleToUserId("junior_edition", team)` returns the `kaneo_user_id` of the `follow_up` member.

#### Scenario: team.follow_up missing is a hard error
- **WHEN** the team map lacks a `follow_up` key entirely
- **THEN** `resolveRoleToUserId` throws `MissingFollowUpError` and the caller MUST surface it before any task is created.

### Requirement: Reverse due-date calculation

The library MUST provide `computeSubtaskDueDates(subtasks, publicationDate, now)` that returns one due date per subtask, walking the subtask list backwards from `publicationDate` and subtracting each subtask's `duration_days` in **business days** (Monday–Friday; Saturday and Sunday are skipped, matching the JSON's `date_calculation_note` and `duration_table_note`) to land on the previous subtask's date.

The function MUST clamp each computed date so it is **never earlier than `now`** (start of today, local time). When a clamp is applied, the function MUST record which subtasks were clamped so the caller can surface a warning after the bulk insert.

The function MUST be pure: the caller passes `now` explicitly.

#### Scenario: Forward chain with no clamp
- **WHEN** the subtask list is `[script (2d), recording (1d), edition (3d), publication (1d)]`, `publicationDate` is 7 business days from `now`, and `now` is today
- **THEN** the returned due dates are at +3, +4, +6, +7 business days from `now` (publication lands on the entered date; the chain walks back through every subtask, skipping weekends) and no subtask is clamped.

#### Scenario: Business-day walk skips weekends
- **WHEN** a subtask's predecessor date falls on a Friday and the successor is `+1` business day later
- **THEN** the successor date is the following Monday (Saturday and Sunday are not counted), so a +1d step from a Friday always lands on Monday.

#### Scenario: Clamp prevents past dates
- **WHEN** the subtask list has 6 subtasks of 1 day each and `publicationDate` is 3 days from now
- **THEN** every subtask whose computed date would land before `now` is clamped to `now`, and the returned `clampedSubtaskIds` array lists each clamped subtask's id in order.

#### Scenario: Empty subtask list returns empty arrays
- **WHEN** the subtask list is empty (a `general_activity`)
- **THEN** the function returns `{ dueDates: [], clampedSubtaskIds: [] }`.

#### Scenario: Past publication date clamps everything
- **WHEN** `publicationDate` is yesterday and the subtask list has any duration > 0
- **THEN** every computed date falls at or before `now`, every subtask is clamped, and the function still returns one entry per subtask in input order.

### Requirement: Subtask description block

The library MUST provide `buildSubtaskDescription(subtask, activityName, hash)` that returns a markdown list suitable for the task description field in Kaneo. The list MUST include, in this order:

1. The activity name as a heading line: `Activity: <activityName>`.
2. The subtask's role, e.g. `- Role: editor`.
3. The subtask's duration in days, e.g. `- Duration: 3 day(s)`.
4. If `client_must_approve` is true: `- Requires client approval`.
5. If `client_must_submit` is true: `- Requires client submission`.
6. If `blocks` is non-empty: `- Blocks: <id1>, <id2>, ...`.
7. The proposed hash on its own line: `Hash: #<HASH>` (or `Hash: (none)` when the activity has no `hash_prefix`).

#### Scenario: Carries every relevant field
- **WHEN** the subtask is `{ id: "edition", role: "editor", duration_days: 3, client_must_approve: true, blocks: ["frontpage"] }` and the activity hash is `REEL-GLO-5`
- **THEN** the returned string contains `Activity:` with the activity name, `Role: editor`, `Duration: 3 day(s)`, `Requires client approval`, `Blocks: frontpage`, and `Hash: #REEL-GLO-5`.

#### Scenario: Omits optional flags when false
- **WHEN** the subtask has `client_must_approve: false` and `blocks: []`
- **THEN** the returned string does NOT contain `Requires client approval` and does NOT contain a `Blocks:` line.

#### Scenario: No hash prefix
- **WHEN** the activity has no `hash_prefix`
- **THEN** the returned string contains `Hash: (none)`.

### Requirement: Template list shape for the UI

The library MUST provide `listActivityEntries(templates)` that returns a flat array of `{ id, label, icon, hashPrefix, source: "activity_type" | "general_activity" }` suitable for rendering the dropdown in the toolbar. The function MUST:

- Emit one entry per `activity_types` entry with `source: "activity_type"`.
- Emit one entry per `general_activities` entry with `source: "general_activity"`.
- Sort by `id` ascending so the dropdown order is stable.

#### Scenario: Stable ordering
- **WHEN** `listActivityEntries(templates)` is called twice on the same templates object
- **THEN** both calls return arrays in the same order.