## Context

Kaneo is a self-hosted project management tool. The board's toolbar currently exposes filter / sort / view-mode controls but no way to bulk-create tasks. The activity planning data — every activity type the agency produces (Reel, Carousel, Ad Campaign, Landing Page, etc.) with their subtask sequences, durations, and role assignments — lives in `apps/web/src/assets/activity-templates.json` and is consumed at runtime by the global-dashboard's `useActivityTemplates` hook for classification, but never by the board itself.

Operators planning a campaign open the board, create a `todo`-column task per subtask, type the title, assign the role, set the due date, and repeat. For a Reel that's 9 iterations; for a CRM build it's 9 as well. This change closes the gap by surfacing the templates in the toolbar.

Two new pieces are needed:

1. **Frontend library** — a typed, pure wrapper over `activity-templates.json` that resolves roles, computes reverse-calculated due dates with a "no past dates" clamp, and renders the per-subtask description.
2. **Frontend UI + atomic backend endpoint** — a toolbar button, dropdown, modality picker, modal, and a new backend route that creates N tasks in one transaction.

The board already imports the templates JSON indirectly (via `useActivityTemplates`), so no new bundling or asset wiring is required.

## Goals / Non-Goals

**Goals:**

- One-click creation of a full activity (Reel, Landing, AD Campaign, …) from inside the board.
- Subtasks land in the project's `todo` column with the correct assignee, due date, and a description carrying the template context (role, duration, approval flag, blocking list, hash).
- Reverse date calculation that never produces a past date; the operator is informed when the schedule has been compressed.
- Atomic creation: either all subtasks are persisted or none are.
- Pure library functions for everything that does not need network or React — testable in isolation.

**Non-Goals:**

- Editing existing activities (out of scope; future work).
- Custom durations per activity (the template's `duration_days` is the source of truth; per-task overrides remain possible in Kaneo after creation).
- Editing `activity-templates.json` from the UI (it is a checked-in config file).
- Hash generation that respects `hash_format` (`#TIPO-CLIENTE-###`); the hash prefix is taken from the template verbatim and the operator enters the activity name. A future change can extend this.
- One-to-many content generation for `ad_campaign` (the template's `generates_content` flag); that is a separate change.
- Migration of existing manual activities into the new flow.

## Decisions

### Decision 1: Frontend library as pure functions in `apps/web/src/features/activity-templates/lib/`

Splitting the library into pure helpers (`resolveRoleToUserId`, `computeSubtaskDueDates`, `buildSubtaskDescription`, `listActivityEntries`, `getSubtaskList`) keeps React out of the calculation. This makes the reverse-date math and the role-resolution logic unit-testable without a DOM.

**Alternative considered:** colocate everything inside the modal component. Rejected because the global-dashboard change already established the `features/<name>/lib/` pattern (`delay-detection.ts`, `activity-hash.ts`, `health-tokens.ts`); reusing the layout keeps the codebase consistent.

### Decision 2: New backend endpoint for atomic bulk creation

Today the frontend would have to call `POST /task` once per subtask (9 round-trips for a Reel). Halfway through a failure leaves the board with a partial activity. We add a new `POST /task/bulk` endpoint that accepts a `{ projectId, tasks: [...] }` payload and creates them in a single Drizzle transaction.

**Endpoint shape** (under `apps/api/src/task/controllers/create-tasks-bulk.ts` and route `apps/api/src/task/index.ts`):

```
POST /task/bulk
Body: {
  projectId: string,
  tasks: Array<{
    title: string,
    description?: string,
    userId: string,
    status: string,             // column id (first column of project, e.g. "todo")
    priority: "urgent" | "high" | "medium" | "low",
    startDate?: string,         // ISO
    dueDate?: string,           // ISO
  }>
}
Returns: { created: Task[] }
```

Validation via Valibot (`v.array(v.object({...}))` with `v.minLength(1)` to forbid empty batches). The controller resolves the column id once for the project, then inserts in a `db.transaction(...)` block. On any insert failure, the transaction rolls back and the controller throws `HTTPException(500, ...)`.

**Alternative considered:** a server-side "expand from template" endpoint that takes `templateId` + `projectId` + `dueDate` and resolves everything on the server. Rejected because the reverse-date calculation needs `now` and a clear "today" boundary; doing it client-side keeps the UI's preview and the server's inserts in lockstep without re-implementing the clamp logic.

### Decision 3: Toolbar receives the button as a slot, not by modifying its responsibilities

`BoardToolbar` already owns filter / sort / view-mode controls. Adding an "New activity" button as another inline control would keep growing the toolbar's surface. Instead we add the button as a small child component mounted by the toolbar (`<ActivityCreateButton project={project} workspaceId={...} />`) so the toolbar stays focused on read-side controls. The new component owns its own dropdown + modal + mutation.

**Alternative considered:** expose an `extraActions` slot in `BoardToolbar` and let the page compose the button. Rejected for the same reason — it adds API surface for a single use; an inline child component is the smaller change.

### Decision 4: Use `sonner` (already in the project) for toasts

The board already uses `sonner` (per CLAUDE.md). The success / clamp-warning toast reuses `toast.success()` and `toast.warning()`. No new dependency.

### Decision 5: Modal library — `dialog` from `@/components/ui/dialog` (already used in board features)

The codebase already has a dialog primitive. Reusing it keeps the modal consistent with the rest of the app and avoids introducing a headless-ui or radix-ui Dialog duplicate.

### Decision 6: `now` is passed explicitly to the reverse-date function

`computeSubtaskDueDates(subtasks, publicationDate, now)` takes `now` as an argument rather than calling `new Date()` internally. The caller (the modal) computes `now = startOfToday()` once on open and reuses it for the preview and the submit. This makes the function pure and keeps the preview and the create-call consistent — the operator sees the same dates that will be persisted.

### Decision 7: The clamp records which subtasks were moved, but does not block submission

The clamp is a UX signal (warning toast), not a hard error. Operators often need to schedule a campaign today even if the duration is tight. Blocking submit would force them to lie about the publication date.

### Decision 8: Durations are business days, not calendar days

`activity-templates.json` declares twice that durations are in business days (`date_calculation_note` and `duration_table_note`). The reverse-date walker skips Saturday and Sunday so a +1d step from a Friday always lands on Monday. The unit tests include a Friday→Monday case to lock this in.

### Decision 9: `client_rel` is a semantic alias for `community`

Several activity templates use `role: "client_rel"` on subtasks like `revision` and `follow-up` (Reel, AD Campaign, Landing Page, …), but the `team` map has no `client_rel` key — the closest semantic match is `community` (Yenifer — Customer communication + Email/CRM strategy). The library treats `client_rel` as a special case that maps to `community` before the generic `follow_up` fallback, so client-relations work is assigned to the right person by default. The generic fallback still applies for any truly unknown role.

### Decision 10: New tasks always go to the canonical `to-do` column

Every task and subtask created by the activity-creation flow MUST land in the project's column with `slug = 'to-do' AND isFinal = false`. The slug is immutable (`updateColumn` only edits `name`, `icon`, `color`, `isFinal`), so this lookup survives operator renames of the column's display name and survives reordering. We do **not** fall back to "first non-final column by position" — the rules can disagree (an operator who reordered to put `Doing` at position 0 would otherwise see new activities skip their `Backlog`-renamed `to-do` column, contradicting the requirement that new work starts in ToDo).

If the lookup finds no row, the bulk endpoint returns HTTP 400 with a clear message and inserts zero rows. The toolbar button also disables itself in that state with a tooltip explaining the fix. The endpoint is the source of truth for the rule; the button disable is UX defense in depth so operators hit the error before going through the modal flow.

## Risks / Trade-offs

- **[Risk] Bulk endpoint bypasses any per-task side effects that `POST /task` triggers today** (event publication, activity logging). **Mitigation:** the bulk endpoint calls the same internal task-creation helper that the single endpoint uses (extracted from `create-task.ts`) so events and side effects fire identically for every subtask. If that refactor proves larger than expected, the bulk controller can call the existing single-task controller in a loop within the transaction; the trade-off is a tiny bit of duplicated validation but identical event semantics.
- **[Risk] The "no past dates" clamp can produce unrealistic schedules** (every subtask stacked on today). **Mitigation:** the warning toast explicitly counts the clamped tasks so the operator notices and can re-scope the activity.
- **[Risk] `follow_up` fallback masks configuration errors** in `activity-templates.json`. **Mitigation:** the template ships with a real `follow_up` member; if a deployment overrides the JSON and removes it, `resolveRoleToUserId` throws `MissingFollowUpError` before any task is created. The frontend surfaces this as a hard error.
- **[Risk] The dropdown could grow long** (currently 15 + 7 = 22 entries). **Mitigation:** add a simple typeahead filter input at the top of the dropdown once entries exceed ~15; out of scope for this change but called out so it lands cleanly later.
- **[Risk] `activity-templates.json` is loaded at runtime by the dashboard hook**; if the board is opened before the templates query resolves, the dropdown renders empty. **Mitigation:** the button is disabled until `templates` is defined; the disabled state is part of the spec.

## Migration Plan

1. Land the frontend library + unit tests (`apps/web/src/features/activity-templates/lib/`).
2. Land the bulk endpoint + a tiny integration test that creates 3 tasks in a project and verifies atomic rollback on a forced failure.
3. Land the toolbar button + dropdown + modality picker + modal + bulk submit. Wire to the new endpoint.
4. Manual QA on a staging workspace: create a Reel, a CRM build, and a general activity (`Brief`); confirm clamp toast for a tight schedule.

**Rollback:** the new endpoint is additive (new route, new controller). Removing the toolbar button reverts the UI to the prior state. No DB migrations are involved.

## Open Questions

- **Hash generation — deferred.** The template's `hash_format` is `#TIPO-CLIENTE-###` but this change does not emit the full hash. Task titles use the `<activity name> - <operator name> - <subtask name>` shape (e.g. `Reel - Your make up - Script`) without a leading `#HASH-`. A follow-up change can introduce a client identifier + sequence number input and prepend the hash to titles; the global-dashboard `parseActivityHash` already falls back gracefully when titles do not match, so dropping the hash is non-breaking for existing classifications.
- **Per-template custom fields.** Some activities carry `kaneo_label_color` (e.g. Reel = `#4B227A`). The current change does not auto-create labels in Kaneo; if desired, a follow-up can map this to the `label` table. Out of scope.
- **AD Campaign's `generates_content` flag.** When the operator creates an AD Campaign, do we prompt for 0..N reel/carousel/post child activities in the same modal? The current change treats AD Campaign as a single activity with subtasks; the content-piece expansion is a future change.