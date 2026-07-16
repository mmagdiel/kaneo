## Why

Agency operators need a single read-only screen that surfaces the operational health of every client, every job, and every committed release at a glance. Today, project status is scattered across per-workspace views in Kaneo, leaving no way to detect that a release is slipping, a client is blocked in review, or a teammate is overloaded until it is already too late. This change adds a **Global** entry to the navigation that aggregates all projects inside the active workspace and answers the three questions that matter to operations: "Which clients are at risk?", "What stage is each job stuck at?", and "Are committed releases for this week on track?"

The page is **scoped to the active workspace, across all projects** (named *Global* to differentiate it from the per-project `Projects` entry, which the sidebar already claims). It is not cross-workspace.

## What Changes

- Add a **Global** entry under the **Overview** section of the sidebar (`NavMain`), grouped with `Projects`, `Members`, and `Invitations`.
- Register the route `/_layout/_authenticated/dashboard/global` and render a dedicated read-only `GlobalDashboardPage`.
- Build the page with five stacked sections, in vertical order:
  1. **Status by Client** — grid of one card per project, each showing the project name, task count, a short status line, a health badge, and a 4 px colored left border. Clicking a card navigates to that project's board inside the active workspace.
  2. **Pending Review** — list of tasks whose current column matches the **client-dependent** slug pattern (fuzzy-match: contains `review` or `block`) AND whose title hash indicates an activity with client approval.
  3. **Releases This Week** — list of tasks with a due date (or implicit delivery date) inside the current `spring_period` AND whose current column is **not** the project's `isFinal` column. Each row shows client, parsed activity hash, due date, and one of three status badges: `Editing`, `Reviewing`, `Not Started`.
  4. **Team Workload** — horizontal card per team member showing the **total number of tasks currently assigned** to them and **how many they completed this week**, plus a workload bar driven by the assigned count against `overloaded_warning` and `overloaded_danger`.
  5. **Slack Panel** — static reference card listing channel-to-event mappings.
- Introduce a pure `delayDetection` module that classifies tasks as **On Time / At Risk / Delayed** and clients as the worst status of their tasks.
- Apply the brand palette (`#639922` green, `#EF9F27` amber, `#E24B4A` red) consistently across status badges, left borders, and workload bars.

## Delay detection rules

- **🔴 Delayed:** the effective due date has passed AND the task is not in the project's `isFinal` column.
- **🟡 At Risk:** the task's current column is fuzzy-matched to a client-dependent state (`review`, `block`) and has been there for more than 24 hours, OR the due date is ≤ 24 hours away and the task's current column is fuzzy-matched to `todo` or `progress`.
- **🟢 On Time:** everything else.
- A client's health is the worst status across that client's tasks.

## Capacity rules

- **Assignment fallback:** when a task has no assignee, treat the `follow-up_interno` team role as the responsible party.
- **Workload thresholds:** pulled from `activity-templates.json` (`overloaded_warning`, `overloaded_danger`).

## Activity type extraction

Task titles are formatted as `#HASH-SLUG-NUMBER` per the agency's hash convention (e.g. `#REEL-GLO-5`). The dashboard parses the leading `#HASH-` token (matched against `hash_prefix` values in `activity-templates.json`) to display the activity type. If the title does not match the pattern, the activity type is rendered as `Unknown`.

## Capabilities

### New Capabilities

- `global-dashboard`: read-only operational dashboard that aggregates all projects in the active workspace (clients at risk, pending reviews, weekly releases, team workload, slack channel reference) using Kaneo's existing REST API.
- `delay-detection`: pure classification module that turns a task + the current `spring_period` into `On Time | At Risk | Delayed`, with client-level rollup, assignee-fallback logic, activity-hash parser, and release aggregation based on `column.isFinal`.

### Modified Capabilities

<!-- No existing spec-level requirements change; this change only adds new behavior. -->

## Impact

- **Frontend (apps/web)** — new route, one new entry under `NavMain`, new page component, new feature folder `src/features/global-dashboard/` containing components, hooks, the `delayDetection` pure module, and an `activityHash` parser.
- **Data sources:**
  - `GET /project?workspaceId=...` (existing) — returns the project list (id, name, icon, slug) for the active workspace. Used purely to enumerate projects; the embedded `tasks[]` is no longer consumed.
  - `GET /task/tasks/:projectId` (existing) — fetched per project; returns the project's columns (with `isFinal`, `slug`, `tasks[]`), `archivedTasks[]`, `plannedTasks[]`, and each task's `labels[]` + `externalLinks[]`. This single per-project response replaces the prior column + basic-tasks pair and unlocks label/external-link rendering.
  - `apps/web/src/assets/activity-templates.json` for templates, team mapping, `spring_period`, `overloaded_warning`, `overloaded_danger`, and `hash_prefix` values.
  - *Note:* the original description references `team-config.json`; that file does not exist. Team mapping is read from `activity-templates.json`'s `team` object.
- **No backend changes**, no new dependencies, no breaking changes.
- **Out of scope:** real-time updates, the `follow-up_interno` hardcoded user id, and any move toward a `team-config.json` file are explicitly deferred to a later change.
