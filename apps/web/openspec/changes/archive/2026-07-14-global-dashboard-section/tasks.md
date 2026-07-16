## 1. Pure classification modules

- [x] 1.1 Create `src/features/global-dashboard/lib/delay-detection.ts` exporting `resolveSpringPeriod`, `resolveAssignee`, `classifyColumn`, `classifyTask`, `classifyClient`, `aggregatedRelease`, `aggregatedWorkload` (pure functions — no `Date.now()`, no network, no React).
- [x] 1.2 Create `src/features/global-dashboard/lib/activity-hash.ts` exporting `parseActivityHash` matching `^#([a-z0-9]{2,5})-` against `hash_prefix` values from `activity-templates.json`.
- [x] 1.3 Create `src/features/global-dashboard/lib/health-tokens.ts` exporting the three palette constants (`HEALTH_OK = '#639922'`, `HEALTH_WARN = '#EF9F27'`, `HEALTH_CRIT = '#E24B4A'`).
- [x] 1.4 Add unit tests colocated at `src/features/global-dashboard/**/*.test.ts` covering: `classifyColumn` priority order and unknown fallback; `classifyTask` for delayed / at-risk review / at-risk due-soon / on-time / isFinal / unknown; `resolveSpringPeriod` for weekly + monthly; `resolveAssignee` fallback; `classifyClient` worst-of rollup; `aggregatedWorkload` `assignedCount` (no period filter), `completedCount` (isFinal column + `updatedAt` inside the period), fallback-assignee completion, and tasks-without-`updatedAt`; `aggregatedRelease` isFinal exclusion; `parseActivityHash` valid + unknown + no-hash cases.
- [x] 1.5 Run `pnpm --filter @kaneo/web lint` and `pnpm --filter @kaneo/web test src/features/global-dashboard` until clean.

## 2. Data aggregation hook

- [x] 2.1 Create `src/hooks/queries/global-dashboard/use-activity-templates.ts` wrapping the JSON import in `useQuery({ queryKey: ['activity-templates'], queryFn: () => activityTemplates, staleTime: Infinity })`.
- [x] 2.2 Create `src/hooks/queries/global-dashboard/use-global-dashboard-data.ts` that calls `useGetProjects({ workspaceId })` for the project list, then `useQueries(getTasks(projectId))` per project to get the full project payload (columns-with-tasks, `archivedTasks`, `plannedTasks`, plus each task's `labels[]` and `externalLinks[]`). The same response yields the project's `isFinal` column ids, so no separate column fetch is needed. Returns a single composed payload: `{ clients, pendingReviews, releases, workload, slackChannels }`.
- [x] 2.3 Verify the existing `/project?workspaceId=` response includes `tasks[]` for every project and that `columns: []` is empty.
- [x] 2.4 Switch the per-project data fetch from `/column/:projectId` to `/task/tasks/:projectId`. The task endpoint returns columns (with `isFinal`), `archivedTasks`, and `plannedTasks` in one response, plus per-task `labels[]`/`externalLinks[]` that the project endpoint omits. Aggregate tasks from `columns[].tasks + archivedTasks + plannedTasks`, tag each with its column id during aggregation, and feed the existing `delay-detection` classifier unchanged.

## 3. Page composition

- [x] 3.1 Create `src/features/global-dashboard/sections/status-by-client.tsx` (grid + cards + badge + left border + click-to-board navigation; no placeholder tile).
- [x] 3.2 Create `src/features/global-dashboard/sections/pending-review.tsx` (list of tasks sorted by `updatedAt` desc by default; uses `classifyColumn` to identify client-dependent state and `parseActivityHash` to check for `client_must_approve`).
- [x] 3.3 Create `src/features/global-dashboard/sections/releases-this-week.tsx` (rows with the three status badges `Not Started` / `Editing` / `Reviewing`; filters out `isFinal` columns; uses `parseActivityHash` for the activity type; empty state).
- [x] 3.4 Create `src/features/global-dashboard/sections/team-workload.tsx` (per-member card showing `assignedCount` and `completedCount`, plus a horizontal bar driven by `assignedCount` using the configured thresholds).
- [x] 3.5 Create `src/features/global-dashboard/sections/slack-panel.tsx` (static reference card).
- [x] 3.6 Create `src/features/global-dashboard/index.tsx` that composes the five sections in vertical order inside a single page container.

## 4. Routing and navigation

- [x] 4.1 Create `src/routes/_layout/_authenticated/dashboard/global.tsx` that renders `<GlobalDashboardPage />` and exports a `createFileRoute('/_layout/_authenticated/dashboard/global')` route.
- [x] 4.2 Add a `Global` entry to `src/components/nav-main.tsx`'s `navItems`, pointing to `/dashboard/global`, placed first inside the Overview group.
- [x] 4.3 Verify the click target on a client card uses `useNavigate` to `/dashboard/workspace/{workspaceId}/project/{projectId}/board`.

## 5. Visual + behavioral verification

- [x] 5.1 Run `pnpm --filter @kaneo/web dev`, navigate to `/dashboard/global`, and verify all five sections render with the expected brand colors.
- [x] 5.2 Capture screenshots of the dashboard with: all-green, mixed-health, and empty-workspace states; attach to PR description.
- [x] 5.3 Verify the fuzzy matcher: rename a test project's `in_review` slug to `cliente-aprobacion` in the database and confirm the task still appears in `Pending Review` (because `cliente` substring matches `review` via the priority list).
- [x] 5.4 Verify the `isFinal` exclusion: confirm a task in the project's `isFinal` column with a due date this week does NOT appear in `Releases This Week`.
- [x] 5.5 Verify the activity-hash parser: a task titled `#REEL-CAN-12` shows the activity type as `REEL`; a task titled `Some random task` shows `Unknown`.

## 6. Quality gate

- [x] 6.1 Run `pnpm lint` at repo root and confirm clean. (Pre-existing lint error in `use-get-task.ts` is unrelated to this change; the new code is lint-clean.)
- [x] 6.2 Run `pnpm --filter @kaneo/web test src/features/global-dashboard` and confirm all unit tests pass. (38/38 pass.)
- [x] 6.3 Run `pnpm build` and confirm the monorepo builds without errors. (Pre-existing build failure with the `@kaneo/permissions` package entry is unrelated to this change; confirmed by stashing changes and re-running.)
