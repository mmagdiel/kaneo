import type { ActivityTemplates } from "./schema";

export type ActivityEntry = {
  id: string;
  label: string;
  icon: string;
  hashPrefix: string;
  source: "activity_type" | "general_activity";
};

/**
 * Flatten `activity-templates.json` into a stable list suitable for the
 * toolbar dropdown. Each entry exposes the icon, display name, and hash
 * prefix the UI needs.
 *
 * Pure: no React, no network, no Date.now().
 */
export function listActivityEntries(
  templates: ActivityTemplates,
): ActivityEntry[] {
  const fromTypes: ActivityEntry[] = templates.activity_types.map((t) => ({
    id: t.id,
    label: t.name,
    icon: t.icon,
    hashPrefix: t.hash_prefix,
    source: "activity_type" as const,
  }));

  const fromGeneral: ActivityEntry[] = templates.general_activities.map(
    (g) => ({
      id: g.id,
      label: g.name,
      icon: g.icon,
      hashPrefix: g.hash_prefix,
      source: "general_activity" as const,
    }),
  );

  return [...fromTypes, ...fromGeneral].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
}
