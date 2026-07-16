## Why

The new bulk task creation endpoint (`POST /task/bulk-create`) introduced by `add-activity-from-templates` resolves every subtask's `role` to a Kaneo user id via `activity-templates.json`'s `team` map. The `manager` role's `kaneo_user_id` in that JSON is the literal placeholder string `"PLACEHOLDER_JOHAN"` — not a real `cuid2`. The DB rejects the insert with an FK violation on `taskTable.userId → userTable.id`, and the bulk controller surfaces this as an opaque 500 because no pre-validation runs against the user table.

## What Changes

- New migration `apps/api/drizzle/0032_seed_team_users.sql` that inserts the eight `team` map members into `userTable` with their `id` matching `kaneo_user_id` from the JSON. The migration replaces the placeholder manager id with a freshly generated `cuid2`. Idempotent (`ON CONFLICT (id) DO NOTHING`).
- Update `apps/api/src/assets/activity-templates.json`: replace `manager.kaneo_user_id = "PLACEHOLDER_JOHAN"` with the same freshly generated `cuid2` so the library resolves to a real id.
- New `meta/0032_snapshot.json` (copy of `meta/0031_snapshot.json`, since this is a data-only migration) and one new entry in `meta/_journal.json` so drizzle's auto-migration runs the SQL on the next API startup.

## Capabilities

### New Capabilities
- (none — pure data fix; no new capabilities.)

### Modified Capabilities
- (none — no spec-level behavior changes. The bulk endpoint behavior is unchanged; this just unblocks the FK.)

## Impact

- **Database**: one new migration that inserts up to 8 rows in `userTable`. Idempotent so production deployments where these users already exist (via Better Auth) are a no-op.
- **Frontend**: one line edit in `activity-templates.json` (the manager's `kaneo_user_id`).
- **Build**: migration metadata updates (`_journal.json` + new snapshot file). Auto-detected by drizzle on next API startup.
- **Risk**: if the `cuid2`s in the pasted JSON don't match what's in production, the migration will conflict on the `email` unique constraint when it runs in production. The current plan assumes the pasted `cuid2`s are the production truth; if they aren't, the operator adjusts the email values in the migration to match (or runs a separate `email` reconciliation). This is a one-time env-config call.