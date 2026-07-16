## Context

Kaneo is a self-hosted project management platform organized around the workspace → project → task hierarchy. The current sidebar (`NavMain`, `src/components/nav-main.tsx`) groups nav items under an **Overview** section with three entries: `Projects`, `Members`, and `Invitations`. There is no cross-project operational view inside a workspace. Agency operators currently have to bounce between per-project boards to assess delivery risk, which means delays are usually discovered after the due date has already slipped.

The agency runs an internal workflow documented in `apps/web/src/assets/activity-templates.json`. That file encodes the team (role → Kaneo user id mapping), the `spring_period` cadence (`weekly`), capacity thresholds (`overloaded_warning: 4`, `overloaded_danger: 6`), the column model (`todo`, `in_progress`, `in_review`, `in_block`, `done`), the activity templates themselves, and the `hash_prefix` values used in task titles. The original description references a `team-config.json` that does not exist; we treat `activity-templates.json` as the single source of truth.

This change adds a **Global** page that aggregates the data Kaneo already exposes, applies the agency's delay logic, and surfaces health visually using the agreed brand palette.

## Goals / Non-Goals

**Goals**

- Provide a single read-only screen that answers, at a glance, the three operational questions in the proposal.
- Apply the brand palette consistently (`#639922` green / `#EF9F27` amber / `#E24B4A` red) to status badges, borders, and bars.
- Centralize delay classification in a pure, unit-testable module so the same logic can later be reused in notifications or Slack integrations.
- Reuse the existing fetchers/hooks patterns; do not introduce new libraries or backend endpoints.
- Implement the page as a normal TanStack Query–driven view (no over-engineering: no virtualization, no WebSocket, no caching layer beyond React Query defaults).

**Non-Goals**

- Editing or creating tasks from this page.
- Real-time updates / WebSocket subscriptions. The page will go stale within the `staleTime` window; that is acceptable for the first version and will be revisited in a later change.
- Notifications or Slack posting triggered from this page (the Slack panel is informational only).
- Resolving the `follow-up_interno` hardcoded user id. A future change will move team config out of the JSON file; the current hardcoded id is acceptable for v1.
- New API endpoints or backend schema changes.
- Migrating data or settings; deployment is just shipping the frontend.
- A separate `team-config.json` file (team mapping already lives in `activity-templates.json`).
- Cross-workspace rollup. The page is scoped to the **active workspace** despite being called "Global."

## Decisions

### D1. Add a new entry under the existing Overview group

**Decision:** Modify `src/components/nav-main.tsx` to add a `Global` entry pointing to `/dashboard/global`. It sits inside the existing `Overview` Collapsible so it inherits the same expansion behavior and styling. It is placed first (above `Projects`) because it is the entry point most users want on landing.

**Rationale:** The proposal says "in the overview section with the global name." Keeping it in the same group respects the existing IA and avoids touching `SidebarGroup` boundaries.

**Alternatives considered:**

- A new sidebar group called "Global". Rejected — the proposal explicitly says "overview section," and adding a new group breaks IA consistency.
- Make it a tab inside `workspace/$workspaceId/index.tsx`. Rejected — the dashboard is intentionally workspace-scoped but project-agnostic.

### D2. Layout in five stacked sections, no virtualization

**Decision:** Render the page as five vertically stacked sections (`Status by Client`, `Pending Review`, `Releases This Week`, `Team Workload`, `Slack Panel`). Each section is its own component under `src/features/global-dashboard/sections/`. The page composes them in order.

**Rationale:** The proposal fixed the section order. Vertical stacking makes the "scan top to bottom" pattern the agency already uses work without learning a new layout. Virtualization is unnecessary at expected scale (≤ 30 projects, ≤ 30 weekly releases).

**Alternatives considered:**

- Two-column layout. Rejected — explicit vertical order in the proposal.
- Tabs per section. Rejected — adds clicks to "see this week's health."

### D3. Single pure `delayDetection` module, no per-section logic

**Decision:** Add `src/features/global-dashboard/lib/delay-detection.ts` exporting:

- `resolveSpringPeriod(date: Date, period: "weekly" | "monthly"): { start: Date; end: Date }` — last day of the period is the implicit delivery date when a task has none.
- `resolveAssignee(task, templates): string` — falls back to `templates.team.follow-up_interno.kaneo_user_id` when the task has no assignee.
- `classifyColumn(slug: string): "todo" | "progress" | "review" | "block" | "done" | "unknown"` — fuzzy-matches a column slug or name to a canonical role by substring (see D7).
- `classifyTask(task, ctx): { status: "on_time" | "at_risk" | "delayed"; reason: string }` — implements the proposal's rules using `classifyColumn` and `ctx.isFinalColumnIds`. Pure: no `Date.now()`, no network, no React.
- `classifyClient(tasks, ctx): { status, summary }` — worst of the task statuses.
- `aggregatedRelease(tasks, ctx, isFinalColumnIds): Release[]` — filters to tasks with effective due date inside the current period AND `task.columnId NOT IN isFinalColumnIds`.
- `aggregatedWorkload(tasks, templates, period, isFinalColumnIds): Workload[]` — counts per team member the **total number of tasks currently assigned** to them (no period filter, so it reflects the full workload snapshot) and the count of tasks **completed this period** (those whose `columnId` is in `isFinalColumnIds` AND whose `updatedAt` falls inside the period, used as a proxy for "moved-to-final" since the schema does not expose a dedicated completion timestamp). The caller passes the union of every project's isFinal column ids so the function does not need to know about per-project state.

**Rationale:** Keeps the rules in one tested, reusable place so the same function can later drive Slack or notifications.

**Alternatives considered:**

- Putting the rules inline inside each section. Rejected — five copies of the same logic.
- Using `useMemo` inside components. Rejected — the rules are not tied to React; pure module makes them testable in isolation.

### D4. Activity hash parser

**Decision:** Add `src/features/global-dashboard/lib/activity-hash.ts` exporting `parseActivityHash(title: string, templates): { type: string; hash: string; rest: string } | null`. The function matches the title against the regular expression `^#([A-Z]{2,5})-` where the captured prefix is one of the `hash_prefix` values defined in `activity-templates.json` (`REEL`, `CAR`, `POST`, `STO`, `LV`, `WEB`, `BRA`, `AD`, `LAN`, `ECO`, `CHT`, `AV`, `EM`, `CRM`, `FUN`). The `type` is the activity's `id` (e.g. `REEL → reel`); the `rest` is the title minus the hash.

**Rationale:** Tasks do not carry an `activityType` field. Parsing the title's `#HASH-` token is the only structured way to surface the activity type on the dashboard without a backend change. The parser is tolerant: if the title does not match, it returns `null` and the section renders the type as `Unknown`.

**Alternatives considered:**

- Add `activityType` to the task table. Rejected — backend change, out of scope.
- Always show `Unknown`. Rejected — most tasks in the agency follow the hash convention, so parsing gives correct results in the common case.

### D5. Per-project `task/tasks/:projectId` fetch replaces the column-only fetch

**Decision:** Reuse `useGetProjects({ workspaceId })` only to enumerate the project list (id + name). For each project, call `getTasks(projectId)` (`GET /task/tasks/:projectId`) once. That single response carries everything the dashboard needs:

- Project metadata (`id`, `name`, `slug`, `icon`, ...).
- `columns[]`, each with its `id`/`slug`, `isFinal` flag, and the tasks in that column. We aggregate the `isFinal` column ids into a `Set` keyed by `projectId` and pass it to `classifyTask` and `aggregatedRelease` via `ctx.isFinalColumnIds`.
- `archivedTasks[]` and `plannedTasks[]` so those tasks flow into the dashboard alongside the columned ones.
- Each task's `labels[]`, `externalLinks[]`, `assigneeName`/`assigneeId`/`assigneeImage` — fields the `/project` endpoint omits.

During aggregation we tag every task with its column id (`{ ...task, columnId: column.id }`) so `classifyTask` and `aggregatedRelease` keep working without a signature change. Archived/planned tasks receive sentinel `columnId`s (`"archived"`, `"planned"`) so they are never treated as `isFinal`.

**Rationale:** The original `/project?workspaceId=` response embedded basic tasks without `labels`, so the dashboard couldn't render tag chips or external-link badges. `/task/tasks/:projectId` returns the same shape the existing project board consumes (`ProjectWithTasks`), so it is already typed, already validated, and already in use elsewhere. By collapsing "fetch columns" and "fetch tasks" into one call we also drop one of the two `useQueries` calls per project.

**Alternatives considered:**

- Add a `/api/global/overview` endpoint. Rejected — out of scope (no backend changes), and the existing per-project endpoint is already comprehensive.
- Keep `/column/:projectId` and add a separate fetch for `labels[]`. Rejected — the task endpoint already returns labels and also reorganises tasks by column, so adding a separate column fetch becomes pure overhead.
- Skip column fetching and trust the canonical slug `done` as the release column. Rejected — the agency may rename `done` per project; `isFinal` is the only authoritative signal.

### D6. Color tokens added locally, not to global Tailwind config

**Decision:** Define three constants `HEALTH_OK = '#639922'`, `HEALTH_WARN = '#EF9F27'`, `HEALTH_CRIT = '#E24B4A'` in `src/features/global-dashboard/lib/health-tokens.ts`. Use them directly via inline `style={{ borderLeftColor }}` where Tailwind does not reach. Add small semantic Tailwind utilities (`bg-[#639922]/10`) only when reused ≥ 3 times.

**Rationale:** Adding Tailwind theme tokens for a one-off feature complicates future renames. A single import is enough.

### D7. Column fuzzy-match by substring

**Decision:** `classifyColumn(slugOrName)` lower-cases the input and tests for substring matches in priority order:

1. `review` (incl. `in_review`, `client_review`, `revision`, `revisar`, `cliente`)
2. `block` (incl. `in_block`, `blocked`, `bloqueado`)
3. `progress` (incl. `in_progress`, `in-progress`, `doing`)
4. `todo` (incl. `to_do`, `to-do`, `pending`)
5. `done` (incl. `completed`, `terminado`, `shipped`)

The first match wins. Anything else returns `unknown`.

**Rationale:** Kaneo does not store a semantic role on columns — the agency is free to rename them. The agency currently uses the English slugs from `activity-templates.json` (e.g. `in_review`, `in_progress`, `in_block`, `done`, `todo`), and the substring match covers those plus obvious Spanish synonyms. The matcher is **best-effort**: an unrecognized slug returns `unknown` and the section treats the task as neutral.

**Alternatives considered:**

- Add a `role` field to `columnTable`. Rejected — out of scope (no backend changes).
- Exact-match on a fixed list of slugs. Rejected — would break the moment the agency renames a column.

**Known limitations:**

- A slug like `client_review_progress` would match `progress` first because of order (we put `review` first to handle `revision` correctly). Order is intentional and documented in the function's JSDoc.
- A future i18n rename (e.g. `revisión` with the accent) will not match. The agency would need to update the matcher, or add a `role` field to columns in a future change.

## Risks / Trade-offs

- **Column rename breaks classification** → if the agency renames a column to a slug that contains none of the fuzzy-match keywords, that column's tasks fall into the `unknown` bucket. *Mitigation:* the `Pending Review` and `Releases This Week` sections simply don't show those tasks; the `Status by Client` card treats them as neutral. Documented in `classifyColumn` JSDoc.
- **N+1 task fetch** → one `getTasks(projectId)` call per project. *Mitigation:* React Query parallelizes the fetches; for ≤ 30 projects the wall clock is dominated by the slowest single project, not the sum. Each response is page-size-50 by default and already covers all columns + archived + planned, so there is no extra round-trip.
- **Activity hash parser is best-effort** → tasks with missing or non-conforming hashes render as `Unknown`. *Mitigation:* the dashboard does not break; the activity type is just shown as `Unknown` and the rest of the row still renders.
- **Stale due-date semantics** → the proposal explicitly defines "no due date → last day of `spring_period`." That misclassifies brand-new tasks as already-late on day one. *Mitigation:* tasks with no due date AND no progress (still in `todo` with no start date) are excluded from classification.
- **`follow-up_interno` is a hardcoded user id** → the team mapping lives in `activity-templates.json`. If Magdiel's Kaneo user id changes, every unassigned task falls off the workload view. *Mitigation:* documented in the function's JSDoc; a future change will move team config to a real config file.
- **No real-time updates** → a task that becomes delayed while the dashboard is open won't refresh until the next cache window. *Mitigation:* set `staleTime` to 60 seconds and rely on TanStack Query's refocus refetch. Documented as deferred to a later change.
- **Static Slack panel goes stale** → the panel hard-codes channel/event pairings. *Mitigation:* comment that this is informational only; a future change could surface the routing from `activity-templates.json` if a `slack_routes` block is added.

## Open Questions

- Confirm that the client card's click target should be the project board (default redirect from `/dashboard/workspace/{wsId}/project/{projectId}/` → `/board`).
