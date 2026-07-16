## Why

Operators running content/development campaigns on Kaneo currently create each subtask of an activity (script → recording → edition → publication, etc.) by hand in the board, then back-date every due date. `activity-templates.json` already defines the canonical subtask sequence, durations, and roles for every activity type the agency produces; that data lives on disk and never reaches Kaneo. The board has no UI to consume it, so the same planning work is duplicated every time a new reel, ad campaign, or landing page is briefed.

This change surfaces the templates in the board itself: one click selects an activity type, the operator enters the publication/delivery date and a name, and Kaneo creates every subtask in the right column with the right assignee and a reverse-calculated due date.

## What Changes

- Add a "New activity" button to `BoardToolbar` next to the view-mode toggle. Clicking it opens a dropdown listing every entry in `activity_types` and `general_activities` (name + icon + hash prefix).
- Selecting an activity type that has `has_modality: true` first prompts the operator to pick an `on_site` / `distance` modality (or the modality labels defined per template); the modality decides which subtask list to expand.
- After selecting an activity (and modality if needed), open a modal asking for:
  - the activity's display name (pre-filled with the activity name only, e.g. `Reel`; the operator can replace it with a per-instance name like `Your make up`),
  - the publication/delivery date (the due date for the *last* subtask).
- On submit, create one Kaneo task per subtask in the selected project. Tasks are named `"<activity name> - <operator name> - <subtask name>"` (e.g. `Reel - Your make up - Script`) — no hash prefix in this change's titles; full `#TIPO-CLIENTE-###` hash generation is deferred. Tasks land in the project's canonical `ToDo` column (the column with `slug = 'to-do' AND isFinal = false`; the slug is immutable so it survives operator renames of the column's display name). The bulk endpoint fails loudly with HTTP 400 if no such column exists — there is no fallback to "first column by position". Tasks are assigned to the team member resolved from the subtask's `role` via `activity-templates.team` (with `client_rel → community` as a semantic alias before the `follow_up` fallback), and are given a due date computed by walking the subtask chain backwards from the operator-entered date.
- Reverse date calculation: start from the publication date and subtract each preceding subtask's `duration_days` going backwards in **business days** (Saturday and Sunday are skipped, matching the JSON's `date_calculation_note`). **A subtask whose computed date would land before today gets clamped to today** — tasks are never assigned in the past, and the system surfaces a warning so the operator knows the schedule has been compressed.
- Each subtask's task description carries the relevant fields from the template (role, duration, `client_must_approve` flag, `blocks` list, etc.) rendered as a small list so the assignee can see context without leaving the board.
- The same button and modal also handle `general_activities` (Brief, Routine follow-up, Organic content report, …) — single-task creation with the activity's own `duration_days` as the due-date offset, no subtask chain.
- A toast confirms how many tasks were created and whether any were date-clamped; if the modal is dismissed or submit fails, no tasks are left behind (atomic create via a single backend endpoint — see design).

## Capabilities

### New Capabilities
- `activity-templates`: Library that loads `activity-templates.json`, exposes a typed schema for `activity_types` / `general_activities` / modalities, and provides pure helpers for resolving a subtask's role to a Kaneo user id, computing reverse-calculated due dates with the "no past dates" clamp, and rendering the per-subtask description block.
- `activity-creation`: UI and mutation flow that adds the toolbar entry, the dropdown, the modality picker, the modal, and the bulk task creation that consumes the library above. Specified independently of any particular activity type so it can be re-used for `general_activities` (which have a single `duration_days`, no subtasks).

### Modified Capabilities
- (none — no existing spec changes; this is a new user-facing surface.)

## Impact

- **Code**: new files under `apps/web/src/features/activity-templates/` (lib, hooks) and `apps/web/src/features/activity-creation/` (toolbar button, dropdown, modal); `BoardToolbar` is modified to receive and render the new button.
- **API**: a new backend endpoint that accepts a list of subtask payloads and creates them atomically (single transaction). Today, the only way to bulk-create is to call `POST /task` per subtask, which is N round-trips and not atomic. The endpoint will live alongside the existing task controllers and follow the same controller/route/validator pattern.
- **Translations**: add new i18n keys for the toolbar button, modal labels, modality picker, and the clamp warning.
- **Schema**: `activity-templates.json` is loaded at runtime via `useActivityTemplates` (already exposed by the global-dashboard change); no DB schema changes.
- **Out of scope for this change**: generating the full `#TIPO-CLIENTE-###` hash. Today's titles are `<activity name> - <operator name> - <subtask name>` with no hash prefix; the global-dashboard `parseActivityHash` already falls back to `null` for titles that don't match, so this is non-breaking for existing classifications. A follow-up change can add a client-identifier + sequence-number input to the modal and prepend the hash.