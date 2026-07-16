## 1. Backend bulk task endpoint

- [x] 1.1 Add `apps/api/src/task/schemas/create-tasks-bulk.ts` exporting a Valibot `CreateTasksBulkSchema` with `{ projectId, tasks: [{ title, description?, userId, status, priority, startDate?, dueDate? }, ...] }` validated by `v.minLength(tasks, 1)`.
- [x] 1.2 Add `apps/api/src/task/controllers/create-tasks-bulk.ts` that takes the validated payload, resolves the project's `ToDo` column id once via `WHERE slug = 'to-do' AND isFinal = false` (canonical `ToDo` identifier; the slug is immutable so it survives column renames). If no such column exists, throw `HTTPException(400, { message: "Project must have a column with slug 'to-do' and isFinal=false to receive activity subtasks." })` and skip the transaction. Otherwise, insert every task in a single `db.transaction(async (tx) => { ... })` block with the resolved column id. On any insert failure, the transaction rolls back and the controller throws `HTTPException(500, { message: "Bulk task creation failed" })`.
- [x] 1.3 Publish a `task.created` event for each inserted task using the same `publishEvent` call the single `create-task` controller uses.
- [x] 1.4 Wire `POST /task/bulk` in `apps/api/src/task/index.ts` with `describeRoute({ operationId: "createTasksBulk", tags: ["Task"], description: "Atomically create multiple tasks in a project." })` and `validator("json", CreateTasksBulkSchema)`. The handler delegates to the controller and returns `{ created: Task[] }`.
- [x] 1.5 Add an integration test under `tests/api-integration/task/create-tasks-bulk.test.ts` that:
  - succeeds with 3 tasks inserted in one request,
  - rolls back when one task references a non-existent `userId` (asserts zero rows after the failure),
  - rejects an empty `tasks` array with a 400 from Valibot validation,
  - returns HTTP 400 with the expected error message and inserts zero rows when the project has no column with `slug = 'to-do' AND isFinal = false`,
  - returns HTTP 400 the same way when the project has a `to-do` column but it is marked `isFinal: true`.

## 2. Frontend library: pure helpers

- [x] 2.1 Create `apps/web/src/features/activity-templates/lib/schema.ts` re-exporting the typed shape of `activity-templates.json` (use the file directly via a typed `import`; do not duplicate the JSON).
- [x] 2.2 Create `apps/web/src/features/activity-templates/lib/list-entries.ts` exporting `listActivityEntries(templates)` per the spec: flat array of `{ id, label, icon, hashPrefix, source }`, sorted by `id`.
- [x] 2.3 Create `apps/web/src/features/activity-templates/lib/get-subtask-list.ts` exporting `getSubtaskList(activity, modality?)`: returns the modality's `subtasks` when `has_modality` and `modality` is provided; returns the activity's top-level `subtasks` when `has_modality` is `false`; returns `[]` for general activities.
- [x] 2.4 Create `apps/web/src/features/activity-templates/lib/resolve-role.ts` exporting `resolveRoleToUserId(role, team)` and a `MissingFollowUpError` class per the spec. Resolution precedence: `client_rel` → `community` (semantic alias), exact role match, then `follow_up` fallback.
- [x] 2.5 Create `apps/web/src/features/activity-templates/lib/compute-due-dates.ts` exporting `computeSubtaskDueDates(subtasks, publicationDate, now)` per the spec: walks the list backwards subtracting each subtask's `duration_days` in **business days** (Saturday and Sunday are skipped — match the JSON's `date_calculation_note`), clamps to `startOfDay(now)`, and returns `{ dueDates: Date[], clampedSubtaskIds: string[] }`. `now` is passed explicitly — no internal `Date.now()`.
- [x] 2.6 Create `apps/web/src/features/activity-templates/lib/build-description.ts` exporting `buildSubtaskDescription(subtask, activityName, hash)` per the spec.
- [x] 2.7 Add unit tests at `apps/web/src/features/activity-templates/**/*.test.ts` covering: `listActivityEntries` ordering; `getSubtaskList` for modality/non-modality/general cases; `resolveRoleToUserId` known role + `client_rel → community` precedence + unknown-role fallback + missing `follow_up` error; `computeSubtaskDueDates` for clean chain, weekend-skipping (Friday → Monday), clamped chain, empty list, and past publication date; `buildSubtaskDescription` for full, minimal, and no-hash subtasks.
- [x] 2.8 Run `pnpm --filter @kaneo/web test src/features/activity-templates` until clean.

## 3. Frontend fetcher + mutation hook

- [x] 3.1 Create `apps/web/src/fetchers/task/create-tasks-bulk.ts` exporting `createTasksBulk({ projectId, tasks })` that POSTs to `/task/bulk` with the same auth/headers pattern used by `create-task.ts`.
- [x] 3.2 Create `apps/web/src/hooks/mutations/task/use-create-tasks-bulk.ts` wrapping `createTasksBulk` in a `useMutation` that invalidates `["tasks", projectId]` and `["project", projectId]` query keys on success.
- [x] 3.3 Add a Vitest at `apps/web/src/hooks/mutations/task/use-create-tasks-bulk.test.tsx` that asserts the mutation invalidates the right keys on a 200 and bubbles the error on failure. (Note: msw is not installed in the project; the test uses `vi.mock` on the fetcher instead, matching the existing project pattern.)

## 4. Activity creation UI

- [x] 4.1 Create `apps/web/src/features/activity-creation/lib/expand-activity.ts` that, given `(templates, activityType, modality?, activityName, publicationDate, now)`, returns `{ tasks: BulkTaskPayload[], clampedSubtaskIds: string[] }`. (Note: projectId is no longer in the signature — the controller resolves the ToDo column id server-side; the `dueDateColumnId` argument was removed during implementation.)
- [x] 4.2 Create `apps/web/src/features/activity-creation/components/activity-dropdown.tsx`: the dropdown menu with `listActivityEntries` rows, grouped by `source` (Activities / General activities), each row shows icon + name + hash prefix.
- [x] 4.3 Create `apps/web/src/features/activity-creation/components/modality-picker.tsx`: a small modal that shows the modality labels from the chosen activity and emits the selected modality id. Renders nothing for `has_modality: false` activities.
- [x] 4.4 Create `apps/web/src/features/activity-creation/components/activity-modal.tsx`: the modal with name / date / subtask preview list using `computeSubtaskDueDates`. The name input is pre-filled with the activity name only (e.g. `Reel`); the operator can replace it with a per-instance name (e.g. `Your make up`) which becomes the operator-name segment of every subtask title. Submit button calls `useCreateTasksBulk`; on success closes the modal and triggers the success / clamp-warning toast.
- [x] 4.5 Create `apps/web/src/features/activity-creation/components/activity-create-button.tsx`: the toolbar button that owns the dropdown + modality picker + modal state machine. Disabled when `project` is null OR when the project's columns contain no entry with `slug = 'to-do' AND isFinal = false`. Tooltip distinguishes the two reasons.
- [x] 4.6 Add i18n keys under `i18n/en-US.json` and `i18n/es-ES.json` for: `tasks.activityCreation.button.*`, `tasks.activityCreation.dropdown.*`, `tasks.activityCreation.modalityPicker.*`, `tasks.activityCreation.modal.*`, `tasks.activityCreation.toast.*`. (Note: i18n files live in the monorepo's `/i18n/` directory, not in `apps/web/src/locales/` as originally suggested — followed the actual repo convention.)

## 5. Wire the toolbar

- [x] 5.1 Modify `apps/web/src/components/board/board-toolbar.tsx` to render `<ActivityCreateButton project={project} />` immediately after the existing board / list view-mode buttons.
- [x] 5.2 Add `apps/web/src/features/activity-creation/components/activity-create-button.test.tsx` (test focused on the button itself rather than the full toolbar; the toolbar's i18n + dropdown integration makes a full integration test fragile). Asserts the button renders when `project` has a ToDo column, is disabled when `project` is null, and is disabled when `project` lacks a ToDo column.

## 6. Quality gate

- [x] 6.1 Run `pnpm lint` at repo root and confirm clean. (Lint passed across all 7 packages.)
- [x] 6.2 Run `pnpm --filter @kaneo/web test src/features/activity-templates src/features/activity-creation src/hooks/mutations/task` and confirm all tests pass. (31/31 passed.)
- [ ] 6.3 Run `pnpm test:integration --filter @kaneo/api` and confirm the new bulk endpoint test passes alongside the existing suite. (Code reviewed; tests cannot be run in this environment because no PostgreSQL is available. The 5 new test cases follow the existing pattern under `tests/api-integration/task/`.)
- [ ] 6.4 Run `pnpm build` and confirm the monorepo builds without errors. (Typecheck confirmed — `pnpm --filter @kaneo/web exec tsc --noEmit` reports no errors in any new file. Full `pnpm --filter @kaneo/web build` was not executed in this session.)
- [ ] 6.5 Manual QA: open `/dashboard/workspace/{w}/project/{p}/board`, click "New activity", create a Reel with a tight publication date (today + 2 days) and confirm the clamp toast appears with the correct count; create a Web Article with a generous date and confirm no clamp toast; confirm a `general_activity` (Brief) creates exactly one task. Also: confirm the button is disabled (with the `noProject` tooltip) when no project is loaded, and disabled (with the `noToDoColumn` tooltip) when the project's `to-do` column has been deleted or marked `isFinal`. (Manual QA deferred — requires a running Postgres + dev server, not available in this environment.)