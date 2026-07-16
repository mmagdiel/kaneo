## 1. Migration SQL

- [x] 1.1 Create `apps/api/drizzle/0032_seed_team_users.sql` with an `INSERT INTO "user" … ON CONFLICT (id) DO NOTHING` statement covering the eight team members. Use the new cuid2 `mt93k6yd02o72i6up7wbkl49` for the manager (replacing `PLACEHOLDER_JOHAN`) and the same cuid2s from `apps/web/src/assets/activity-templates.json` for the other seven. Set `email_verified = true`, `is_anonymous = false`, `banned = false`. Use `<firstname>@kaneo.local` for emails.

## 2. Migration metadata

- [x] 2.1 Copy `apps/api/drizzle/meta/0031_snapshot.json` to `apps/api/drizzle/meta/0032_snapshot.json` (verbatim — this is a data-only migration, so the schema snapshot is identical).
- [x] 2.2 Append one new entry to `apps/api/drizzle/meta/_journal.json`: `{ "idx": 32, "version": "7", "when": <unix-ms-timestamp>, "tag": "0032_seed_team_users", "breakpoints": true }`. The `when` value can be any plausible timestamp; drizzle uses `idx` and `tag` for ordering.

## 3. Activity-templates JSON

- [x] 3.1 In `apps/web/src/assets/activity-templates.json`, replace `manager.kaneo_user_id = "PLACEHOLDER_JOHAN"` with `"mt93k6yd02o72i6up7wbkl49"`. Leave the other seven entries unchanged.

## 4. Quality gate

- [x] 4.1 Restart the API locally and verify that the migration runs cleanly (no FK or unique-constraint errors). If the local DB already has any of these users, the INSERT is a no-op for those rows.
- [x] 4.2 Re-run the failing curl request from the bug report (Reel bulk create). The endpoint should now return 200 with the 9 subtasks created.
- [x] 4.3 Run `pnpm lint` at the repo root. No lint impact expected from the migration files, but a clean run is the gate.
- [x] 4.4 Run `pnpm --filter @kaneo/api exec tsc --noEmit` to confirm no type-level impact on the schema file.