## ADDED Requirements

### Requirement: Toolbar exposes a "New activity" button

The `BoardToolbar` component MUST render a "New activity" button to the right of the existing view-mode toggle (`board` / `list`). The button MUST:

- Be visible whenever a project is loaded into the board (i.e. `project` prop is non-null and belongs to the active workspace).
- Open a dropdown menu on click. The dropdown lists every entry returned by `listActivityEntries(templates)`, grouped by `source` (`Activities` then `General activities`), each row showing the entry's icon, name, and hash prefix.
- Trigger the activity-creation flow (see below) when an entry is selected.
- Be disabled (no-op click) when `project` is null.

#### Scenario: Button is present in the toolbar
- **WHEN** the board renders for a project with at least one column
- **THEN** the toolbar contains a button labelled "New activity" to the right of the view-mode toggle.

#### Scenario: Dropdown lists every activity type
- **WHEN** the operator clicks "New activity"
- **THEN** the dropdown shows one row per entry in `activity_types` (Reel, Carousel, Post, Story, Long Video, Web Article, Branding, AD Campaign, Landing Page, Ecommerce, Chatbot, Asesor Virtual, Email Marketing, CRM, Funnel) and one row per entry in `general_activities` (Brief, Routine follow-up, Organic content report, Paid content report, Content Pillars, Content Introduction, Development introduction).

#### Scenario: Selecting a modality-having activity prompts for modality
- **WHEN** the operator selects an activity whose `has_modality` is `true` (e.g. Reel)
- **THEN** the UI shows a modality picker with the modality labels defined on the template (e.g. "on_site (the agency records)" / "A distance (el cliente graba)") before opening the modal. The picker disappears once a modality is selected; clicking outside cancels the flow.

#### Scenario: Selecting a modality-less activity skips the modality picker
- **WHEN** the operator selects an activity whose `has_modality` is `false` (e.g. Web Article) or any `general_activity`
- **THEN** the modality picker is not shown and the modal opens directly.

### Requirement: Modal collects publication date and name

After an activity (and modality if applicable) is chosen, the system MUST open a modal with the following fields:

- **Name**: text input, pre-filled with the activity name only (e.g. `Reel`) and editable. The operator can keep this default for activities that don't need a per-instance name, or replace it with a campaign-style name (e.g. `Your make up`). Required, non-empty after trim.
- **Publication / delivery date**: date input, required, must be a valid date.
- **Preview list**: a read-only list showing every subtask (or, for `general_activity`, the single task) with its `name`, `role`, and computed due date. Computed dates use `now = startOfToday` and skip weekends (business days) so the preview matches what will be created.
- **Submit** button labelled "Create activity". Disabled until both fields are valid.
- **Cancel** button that closes the modal without creating anything.

#### Scenario: Submit disabled until valid
- **WHEN** the modal opens and the operator has not entered a name or date
- **THEN** the "Create activity" button is disabled and cannot be clicked.

#### Scenario: Preview reflects clamp
- **WHEN** the publication date is 3 days from today and the activity has 6 subtasks of 1 day each
- **THEN** the preview list shows the first subtasks clamped to today (visually distinguished, e.g. muted style) and the last subtasks at their computed dates, in input order.

#### Scenario: Preview reflects business-day math
- **WHEN** the publication date is the following Friday and a subtask's predecessor lands on the prior Friday
- **THEN** the preview shows that subtask on the following Monday (Saturday and Sunday are not counted as business days), regardless of the calendar gap.

#### Scenario: Cancel closes without creating tasks
- **WHEN** the operator clicks "Cancel" or presses Escape
- **THEN** the modal closes and no Kaneo tasks are created.

### Requirement: Atomic bulk task creation

On submit, the system MUST call a single backend endpoint that creates every subtask (or, for `general_activity`, the single task) in one request. The endpoint MUST accept an array of task payloads and create them in a single database transaction; if any subtask fails to insert, the entire batch is rolled back and no tasks are persisted.

Each task payload MUST contain:

- `projectId` — the project selected by the operator.
- `title` — `"<activity name> - <operator name> - <subtask name>"` exactly (e.g. `Reel - Your make up - Script`). The full `#TIPO-CLIENTE-###` hash is **not** included in this change's titles; hash generation is deferred to a follow-up.
- `description` — the markdown list returned by `buildSubtaskDescription`.
- `status` — the id of the project's column with `slug = 'to-do' AND isFinal = false`, looked up once per request (the canonical `ToDo` column identifier; the slug is immutable so the operator's renames of the column's display name do not change it). Resolution MUST fail loudly if no such column exists — the controller MUST NOT fall back to "first column by position" or any other heuristic.
- `priority` — the activity's `default_priority`.
- `userId` — the `kaneo_user_id` returned by `resolveRoleToUserId` for the subtask's `role`.
- `dueDate` — the date computed by `computeSubtaskDueDates` for that subtask's index, clamped to today.

For a `general_activity`, the array has exactly one entry whose `dueDate` is `publicationDate` (also clamped to today).

#### Scenario: Single round-trip creates every subtask
- **WHEN** the operator submits the modal for a Reel (9 subtasks) with operator-supplied name `Your make up`
- **THEN** the frontend issues exactly one POST request to the bulk endpoint and, on success, the project shows 9 new tasks in the project's first non-final column with titles matching `"Reel - Your make up - <subtask name>"`.

#### Scenario: Failure rolls back the batch
- **WHEN** the bulk endpoint fails partway through (e.g. one subtask references a deleted label)
- **THEN** zero tasks are persisted and the modal shows an error toast; reopening the modal shows the operator the same fields they last typed.

#### Scenario: Atomicity holds for general activities too
- **WHEN** the operator submits the modal for a `general_activity` (1 task)
- **THEN** the endpoint is called once, and on failure the single task is rolled back.

#### Scenario: Bulk creation fails when no ToDo column exists
- **WHEN** the operator submits the modal for a project whose columns have no entry with `slug = 'to-do' AND isFinal = false` (column was deleted, or the project uses a custom template without one)
- **THEN** the bulk endpoint returns HTTP 400 with message `"Project must have a column with slug 'to-do' and isFinal=false to receive activity subtasks."`, zero rows are inserted, and the modal shows the error toast without changing the form state.

### Requirement: Success and warning feedback

On successful creation, the system MUST:

- Close the modal.
- Invalidate the project's task queries so the new tasks appear on the board.
- Show a toast: `"Created <N> tasks for <activity name>"` where N is the number of subtasks created.

If any subtask was date-clamped (because the computed date would have been in the past), the toast MUST include a secondary line listing the count: `"<N> tasks scheduled before today — moved to today."`.

#### Scenario: Clean creation shows simple toast
- **WHEN** the operator submits the modal for a Web Article (6 subtasks) and no clamping occurs
- **THEN** the toast says `"Created 6 tasks for Web Article"` with no second line.

#### Scenario: Clamped creation shows warning
- **WHEN** the operator submits the modal for an activity whose chain exceeds the available window so 3 subtasks were clamped
- **THEN** the toast says `"Created N tasks for <activity name>"` followed by `"3 tasks scheduled before today — moved to today."` and the board query is invalidated once.

### Requirement: Disabled state when no project is loaded

The "New activity" button MUST be disabled and render a tooltip when no project is loaded OR when the loaded project has no column with `slug = 'to-do' AND isFinal = false`. The dropdown MUST NOT open in either state. The button MUST distinguish the two reasons in the tooltip text.

#### Scenario: Button disabled on the empty board
- **WHEN** the board renders without a project
- **THEN** the "New activity" button has `aria-disabled="true"` (or the equivalent), the tooltip reads "Open a project to create an activity", and clicking it does not open the dropdown.

#### Scenario: Button disabled when project lacks a ToDo column
- **WHEN** the project is loaded but has no column with `slug = 'to-do' AND isFinal = false` (e.g. the column was deleted)
- **THEN** the "New activity" button is disabled, the tooltip reads "This project has no ToDo column. Add a column with slug `to-do` (and `isFinal: false`) to enable activity creation.", and the dropdown does not open.