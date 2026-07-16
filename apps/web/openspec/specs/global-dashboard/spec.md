# global-dashboard

## Purpose

TBD

## Requirements

### Requirement: Global navigation entry

The sidebar Overview group MUST include a `Global` entry that links to `/dashboard/global`. The entry MUST be reachable by every authenticated user that belongs to at least one workspace. The entry MUST NOT appear if the user has no active workspace.

#### Scenario: User with an active workspace
- **WHEN** the active workspace is loaded and the sidebar renders
- **THEN** the Overview group contains a `Global` entry alongside `Projects`, `Members`, and `Invitations`.

#### Scenario: User without an active workspace
- **WHEN** no active workspace exists for the current user
- **THEN** the `Global` entry is hidden (consistent with the existing rule for `NavMain`).

### Requirement: Global dashboard page renders five sections

The route `/dashboard/global` MUST render a single read-only page composed of the following sections, in this vertical order:

1. **Status by Client**
2. **Pending Review**
3. **Releases This Week**
4. **Team Workload**
5. **Slack Panel**

The page MUST NOT expose any action that creates, edits, deletes, or assigns tasks.

#### Scenario: Successful render
- **WHEN** the user opens `/dashboard/global` with at least one project and member in the active workspace
- **THEN** the page renders all five sections with their data, in the order above, with no visible edit/delete controls.

#### Scenario: Empty workspace
- **WHEN** the active workspace has zero projects
- **THEN** the page renders the `Status by Client` section in an empty state, renders the other sections in an empty state, and still renders the `Slack Panel`.

### Requirement: Status by Client grid

The `Status by Client` section MUST render a responsive grid of cards, one per project in the active workspace. Each card MUST display:

- The project name.
- The total number of tasks associated with the project.
- A short status line summarizing the worst task statuses (e.g. "1 under review", "2 delayed").
- A health badge whose color follows the brand palette: `#639922` for On Time, `#EF9F27` for At Risk, `#E24B4A` for Delayed.
- A 4 px left border colored with the same health color.

The grid MUST cap at six visible cards and overflow into a scrollable container if more projects exist.

Clicking a project card MUST navigate the user to that project's board inside the active workspace (route: `/dashboard/workspace/{workspaceId}/project/{projectId}/board`).

#### Scenario: Card with mixed task health
- **WHEN** a project has one delayed task and two on-time tasks
- **THEN** the card health is `delayed` (red border and badge), the status line reads "1 delayed", and the total task count is `3`.

#### Scenario: Card click navigation
- **WHEN** the user clicks a project card
- **THEN** the application navigates to `/dashboard/workspace/{workspaceId}/project/{projectId}/board` for that project.

#### Scenario: Six-card cap with overflow
- **WHEN** the workspace contains eight projects
- **THEN** the grid shows the first six cards, and a vertical scrollbar appears inside the grid container to reach the remaining two cards.

### Requirement: Pending Review list

The `Pending Review` section MUST list every task that:

1. Has a `columnId` whose column's `isFinal` is `false` AND whose `slug` fuzzy-matches a client-dependent state (`review` or `block`), AND
2. Has a parsed activity hash (from `parseActivityHash`) AND the corresponding activity type includes at least one subtask with `client_must_approve=true`.

The list MUST be sorted by `updatedAt` in descending order (most recently changed first) as a default ordering; no other sort order is defined.

Each row MUST display the task title and the project name.

#### Scenario: Task without client approval flag
- **WHEN** a task is in a review-classified column but its activity template has no subtask with `client_must_approve=true`
- **THEN** the task does not appear in this section.

#### Scenario: Task in a non-client-dependent column
- **WHEN** a task is in `in_progress` (which does not fuzzy-match `review` or `block`)
- **THEN** the task does not appear in this section regardless of its activity hash.

### Requirement: Releases This Week list

The `Releases This Week` section MUST list every task that:

1. Has an effective due date (explicit `dueDate` or implicit delivery date from `resolveSpringPeriod`) inside the current `spring_period`, AND
2. Has a `columnId` that is NOT in the project's `isFinal` set (i.e. the task has not yet been published/released).

For weekly `spring_period`, the period runs from Monday 00:00 to Sunday 23:59:59 in the user's local timezone.

Each row MUST display:

- The client name (project name).
- The parsed activity hash (e.g. `#REEL-GLO-5`) or `Unknown` if the title does not match the hash pattern.
- The due date.
- A status badge that maps the current column to one of exactly three values:
  - `Not Started` when the column fuzzy-matches `todo`.
  - `Editing` when the column fuzzy-matches `progress`.
  - `Reviewing` when the column fuzzy-matches `review` or `block`.

If no releases match, the section MUST render an empty-state message ("No releases scheduled for this week").

#### Scenario: Releases within the period
- **WHEN** today is Wednesday and the period ends Sunday, with three tasks having due dates between today and Sunday in a non-final column
- **THEN** the section lists those three tasks with their due dates and status badges.

#### Scenario: Empty state
- **WHEN** no task has a due date in the current period outside an `isFinal` column
- **THEN** the section renders the empty-state message and no rows.

#### Scenario: Out-of-period releases
- **WHEN** a task's due date is the following Monday
- **THEN** the task is NOT rendered in this week's section (it appears in the next period's view).

#### Scenario: Already-released task is excluded
- **WHEN** a task has a due date in this period but its current column has `isFinal: true`
- **THEN** the task is NOT rendered in this section.

#### Scenario: Three-badge constraint
- **WHEN** any row in the section is rendered
- **THEN** the status badge text is exactly one of `Not Started`, `Editing`, or `Reviewing` — no other strings are permitted.

### Requirement: Team Workload list

The `Team Workload` section MUST render one horizontal card per team member defined in `activity-templates.json` (`team` object). For each member, the card MUST display:

- The member's display name.
- The `assignedCount`: the **total number of tasks currently assigned** to the member, with the `follow-up_interno` fallback applied to unassigned tasks (see delay-detection spec). There is no period filter on this count.
- The `completedCount`: how many of those tasks the member **completed this week** — tasks in the project's `isFinal` column whose `updatedAt` falls inside the current `spring_period` (see delay-detection spec).
- A horizontal bar showing the relative workload, driven by `assignedCount` against `overloaded_danger`.

The bar's color MUST follow the thresholds from `activity-templates.json`, applied to `assignedCount`:

- Green (`#639922`) when `assignedCount` is below `overloaded_warning`.
- Amber (`#EF9F27`) when `overloaded_warning <= assignedCount < overloaded_danger`.
- Red (`#E24B4A`) when `assignedCount >= overloaded_danger`.

The bar's fill width MUST be `min(100%, assignedCount / overloaded_danger * 100%)`.

#### Scenario: Member below warning
- **WHEN** a member has `assignedCount = 2` (with 1 of those `completedCount` this week) and `overloaded_warning` is 4
- **THEN** the card shows the assigned and completed numbers, and the bar is rendered green with a fill of `2 / 6 * 100%`.

#### Scenario: Member above danger
- **WHEN** a member has `assignedCount = 7` (with `completedCount = 2`) and `overloaded_danger` is 6
- **THEN** the card shows the assigned and completed numbers, and the bar is rendered red with a fill of `100%`.

#### Scenario: No completions yet this week
- **WHEN** every team member has `completedCount = 0`
- **THEN** each card renders the completed count as `0` and the bar is driven solely by `assignedCount`.

### Requirement: Slack reference panel

The `Slack Panel` section MUST render a static reference card listing the channel-to-event mapping:

- `#briefs` — client submits a brief.
- `#validations` — client approval requested (any subtask with `client_must_approve=true`).
- `#posts` — content published.
- `#overdue` — task becomes delayed (see delay-detection spec).
- `#team-general` — anything not covered by the above.

The panel MUST be informational only: it MUST NOT post messages, link to Slack, or change behavior based on its content.

#### Scenario: Slack panel renders
- **WHEN** the page is rendered
- **THEN** the `Slack Panel` section is always visible regardless of workspace data state.

### Requirement: Brand palette consistency

Every health badge, left border, and workload bar in the dashboard MUST use exactly the colors:

- On Time: `#639922`
- At Risk: `#EF9F27`
- Delayed: `#E24B4A`

No other colors are permitted for these elements.

#### Scenario: Palette usage
- **WHEN** any status indicator is rendered
- **THEN** its computed CSS color is exactly one of the three hex values above.

### Requirement: Page is read-only

The Global dashboard MUST NOT contain any control that creates, updates, deletes, or reassigns a task, project, workspace, or member.

#### Scenario: No mutation controls
- **WHEN** the page is rendered
- **THEN** no buttons, forms, or interactive controls are present except the project card navigation links described above.
