# delay-detection

## Purpose

TBD

## Requirements

### Requirement: Column role classification (fuzzy-match)

A pure function `classifyColumn(slugOrName: string): "todo" | "progress" | "review" | "block" | "done" | "unknown"` MUST return the canonical role for any given column slug or name by lower-casing the input and testing for substring matches in this priority order:

1. `review` (matches `in_review`, `client_review`, `revision`, `revisar`, `revisión`, `cliente`, etc.)
2. `block` (matches `in_block`, `blocked`, `bloqueado`, etc.)
3. `progress` (matches `in_progress`, `in-progress`, `doing`, etc.)
4. `todo` (matches `todo`, `to_do`, `to-do`, `pending`, etc.)
5. `done` (matches `done`, `completed`, `terminado`, `shipped`, etc.)

The first match wins. If no keyword matches, the function returns `unknown`.

The function MUST be pure: no React, no network, no `Date.now()`. The input is normalized via `toLowerCase()` once; all substring tests operate on the normalized string.

#### Scenario: Canonical English slugs
- **WHEN** the slug is `in_progress`
- **THEN** `classifyColumn` returns `"progress"`.

#### Scenario: Spanish synonym
- **WHEN** the name is `Bloqueado`
- **THEN** `classifyColumn` returns `"block"`.

#### Scenario: Unrecognized slug
- **WHEN** the slug is `archived`
- **THEN** `classifyColumn` returns `"unknown"`.

#### Scenario: Review wins over progress
- **WHEN** the slug is `client_review_progress` (hypothetical)
- **THEN** `classifyColumn` returns `"review"` (priority 1 wins over priority 3).

### Requirement: Task health classification

A pure function `classifyTask(task, context)` MUST return one of `on_time`, `at_risk`, or `delayed` for every given task, where `context` provides:

- `now: Date` — the current instant.
- `templates` — the activity-templates object (for `spring_period`).
- `isFinalColumnIds: Set<string>` — the set of column ids that have `isFinal: true` for the task's project.

The classification rules MUST be:

1. **Delayed** if the task's effective due date is before `now` AND the task's `columnId` is NOT in `isFinalColumnIds`.
2. **At Risk** if any of the following hold:
   - `classifyColumn(task.status)` returns `review` or `block` AND the task's `updatedAt` is more than 24 hours before `now`.
   - `classifyColumn(task.status)` returns `todo` or `progress` AND the effective due date is within 24 hours of `now`.
3. **On Time** otherwise.

The function MUST be pure (no `Date.now()`, no network, no React). The current instant MUST be passed via `context.now`.

#### Scenario: Delayed task
- **WHEN** a task's due date was two days ago and its current column is not `isFinal`
- **THEN** `classifyTask` returns `delayed`.

#### Scenario: At-risk review (fuzzy)
- **WHEN** a task's `status` slug is `cliente` (fuzzy-matches `review`) and `updatedAt` is 30 hours ago
- **THEN** `classifyTask` returns `at_risk`.

#### Scenario: At-risk due date approaching
- **WHEN** a task's due date is in 12 hours and its column fuzzy-matches `todo`
- **THEN** `classifyTask` returns `at_risk`.

#### Scenario: On-time progress
- **WHEN** a task's due date is in 5 days and its column fuzzy-matches `progress` with no review bottleneck
- **THEN** `classifyTask` returns `on_time`.

#### Scenario: Task in isFinal column is never delayed
- **WHEN** a task's due date was yesterday but its `columnId` IS in `isFinalColumnIds`
- **THEN** `classifyTask` returns `on_time`.

#### Scenario: Unrecognized column
- **WHEN** a task's `status` slug is `archived` (no fuzzy match)
- **THEN** `classifyTask` returns `on_time` (treated as neutral).

### Requirement: Implicit delivery date

When a task has no explicit `dueDate`, the system MUST compute the implicit delivery date as the last day of the current `spring_period`:

- Weekly: the upcoming Sunday at 23:59:59 local time.
- Monthly: the last day of the current month at 23:59:59 local time.

The implicit date MUST be returned by `resolveSpringPeriod(date, period)` and used by `classifyTask` and `aggregatedRelease` for any task without an explicit due date.

Tasks without a `dueDate` AND without any progress (i.e. `classifyColumn(status) === 'todo'`) MUST be classified as `unknown` and excluded from the dashboard.

#### Scenario: Weekly fallback
- **WHEN** today is Wednesday July 8, 2026 and `spring_period` is `weekly`
- **THEN** the implicit delivery date is Sunday July 12, 2026 23:59:59 local time (the last day of the Mon–Sun week containing July 8). *Note: this corrects the earlier draft; the week starts Monday and ends Sunday, so the last day is Sunday, not Saturday.*

#### Scenario: Monthly fallback
- **WHEN** today is July 8, 2026 and `spring_period` is `monthly`
- **THEN** the implicit delivery date is July 31, 2026 23:59:59 local time.

#### Scenario: Empty new task
- **WHEN** a task has no due date and is in a `todo`-classified column
- **THEN** the task is excluded from the dashboard as `unknown`.

### Requirement: Assignee fallback

`resolveAssignee(task, templates)` MUST return the task's `userId` (assignee) when one is present, and MUST otherwise return the Kaneo user id of the `follow-up_interno` role from `activity-templates.json`.

#### Scenario: Task with assignee
- **WHEN** a task has `userId = "abc123"`
- **THEN** `resolveAssignee` returns `"abc123"`.

#### Scenario: Task without assignee
- **WHEN** a task has no `userId` and `templates.team.follow-up_interno.kaneo_user_id` is `"M-1"`
- **THEN** `resolveAssignee` returns `"M-1"`.

### Requirement: Client health rollup

`classifyClient(tasks, context)` MUST return the worst health across the given tasks, ordered `delayed > at_risk > on_time`. If the task list is empty, the client MUST be classified as `on_time` with an empty summary.

The function MUST also return a `summary` object containing counts: `{ delayed: number; at_risk: number; on_time: number; total: number }`.

#### Scenario: Mixed client
- **WHEN** a client has one delayed task, one at-risk task, and three on-time tasks
- **THEN** `classifyClient` returns `{ status: "delayed", summary: { delayed: 1, at_risk: 1, on_time: 3, total: 5 } }`.

#### Scenario: All green client
- **WHEN** a client has only on-time tasks
- **THEN** `classifyClient` returns `{ status: "on_time", summary: ... }`.

#### Scenario: Empty client
- **WHEN** a client has no tasks
- **THEN** `classifyClient` returns `{ status: "on_time", summary: { delayed: 0, at_risk: 0, on_time: 0, total: 0 } }`.

### Requirement: Workload aggregation

`aggregatedWorkload(tasks, templates, period, isFinalColumnIds)` MUST return one entry per team member defined in `templates.team`. Each entry MUST contain:

- `userId`, `name`, `description` from the team map.
- `assignedCount` = total number of tasks whose effective assignee (after `resolveAssignee` fallback to `follow-up_interno`) equals the member's `kaneo_user_id`. There is NO period filter on this count — it is the current workload snapshot, regardless of due date.
- `completedCount` = number of those tasks that are **completed this period**, defined as: the task's `columnId` is in `isFinalColumnIds` AND `task.updatedAt` falls inside `[period.start, period.end]`. We use `updatedAt` as a proxy for the moment the task was moved to the final column because the schema does not expose a dedicated `completedAt`. Tasks without an `updatedAt` (or with `updatedAt` outside the period) are NOT counted toward `completedCount`.

`isFinalColumnIds` is the union of every project's `isFinal` column ids, passed in by the caller so the function does not need to know about per-project state. Column ids are cuid2 strings and unique across projects in practice.

The function MUST NOT apply overdue classification — it only counts tasks.

#### Scenario: Counting assignments per member (no period filter)
- **WHEN** member A has 5 tasks assigned (3 explicit, 2 fallback) and member B has 1 task, with no constraints on due date
- **THEN** the result contains `{ userId: A, assignedCount: 5, completedCount: 0 }` and `{ userId: B, assignedCount: 1, completedCount: 0 }`.

#### Scenario: Completed tasks counted only when in isFinal and updated in period
- **WHEN** member A has 4 assigned tasks, of which 2 are in an isFinal column with `updatedAt` inside the current period, 1 is in an isFinal column with `updatedAt` outside the period, and 1 is not yet in an isFinal column
- **THEN** the result for member A is `{ assignedCount: 4, completedCount: 2 }`.

#### Scenario: Fallback assignee counts unassigned completions
- **WHEN** a task is in an isFinal column, has `updatedAt` inside the period, and has no `userId` (so `resolveAssignee` returns the `follow-up_interno` member)
- **THEN** the result for the `follow-up_interno` member has its `completedCount` incremented by one and its `assignedCount` incremented by one.

#### Scenario: Tasks without updatedAt do not count toward completedCount
- **WHEN** a task is in an isFinal column but has no `updatedAt`
- **THEN** the task increments `assignedCount` but NOT `completedCount`.

### Requirement: Release aggregation

`aggregatedRelease(tasks, ctx, isFinalColumnIds)` MUST return the tasks that:

1. Have an effective due date (explicit or implicit from `resolveSpringPeriod`) that falls inside the current `spring_period`, AND
2. Have a `columnId` that is NOT in `isFinalColumnIds` (i.e. the task has not been released yet).

Each returned entry MUST contain: `taskId`, `projectId`, `clientName`, `activityHash` (the parsed `#HASH-` from the title, or `null` if the title does not match), `dueDate`, and a `badge` value of exactly one of:

- `Not Started` when `classifyColumn(task.status) === 'todo'`.
- `Editing` when `classifyColumn(task.status) === 'progress'`.
- `Reviewing` when `classifyColumn(task.status)` is `review` or `block`.

If `classifyColumn(task.status)` returns a value other than `todo`, `progress`, `review`, or `block` (i.e. `done` or `unknown`), the entry has no badge; the row surfaces this column-misclassification signal to the operator rather than hiding it behind a default mapping.

#### Scenario: Release in editing
- **WHEN** a task has subtask `edition` and due date inside the period, with a `progress`-classified column
- **THEN** it appears with badge `Editing`.

#### Scenario: Out-of-period release
- **WHEN** a task's effective due date is after the period end
- **THEN** it does NOT appear in the release list.

#### Scenario: Released task is excluded
- **WHEN** a task's due date is inside the period but its `columnId` is in `isFinalColumnIds`
- **THEN** it does NOT appear in the release list.

### Requirement: Activity hash parser

A pure function `parseActivityHash(title: string, templates): { hash: string; type: string; rest: string } | null` MUST extract the leading `#HASH-` token from a task title when it matches a known activity type.

The parser MUST:

1. Lower-case the title.
2. Test against the pattern `^#([a-z0-9]{2,5})-` to capture the hash.
3. Look up the hash in `templates.activity_types` by `hash_prefix` (matched case-insensitively).
4. Return `{ hash: matchedHash.toUpperCase(), type: activity.id, rest: title without the `#HASH-` prefix }` on success.
5. Return `null` if the title does not match the pattern or the hash is unknown.

The function MUST be pure.

#### Scenario: Valid reel hash
- **WHEN** the title is `#REEL-GLO-5 - Hero video`
- **THEN** `parseActivityHash` returns `{ hash: "REEL", type: "reel", rest: "- Hero video" }` (or similar: prefix stripped, rest preserved).

#### Scenario: Unknown hash
- **WHEN** the title is `#XYZ-123`
- **THEN** `parseActivityHash` returns `null`.

#### Scenario: No hash
- **WHEN** the title is `Some random task`
- **THEN** `parseActivityHash` returns `null`.
