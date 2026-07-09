type ActivityType = {
  id: string;
  hash_prefix: string;
};

export type ActivityTemplatesSubset = {
  activity_types: ActivityType[];
};

export type ParsedActivityHash = {
  hash: string;
  type: string;
  rest: string;
};

/**
 * Parse the leading `#HASH-` token from a task title when it matches a known
 * activity type.
 *
 * The pattern is `^#([a-z0-9]{2,5})-` matched case-insensitively against the
 * raw title. On success, the matched prefix is resolved against
 * `templates.activity_types[*].hash_prefix` (also case-insensitively) to
 * surface the canonical activity id. On failure (no leading `#`, prefix too
 * short/long, or hash unknown to the templates) the function returns `null`
 * so callers can render `Unknown` without throwing.
 *
 * Pure: no React, no network, no `Date.now()`.
 */
export function parseActivityHash(
  title: string,
  templates: ActivityTemplatesSubset,
): ParsedActivityHash | null {
  if (!title) return null;

  const match = /^#([a-z0-9]{2,5})-/i.exec(title.trim());
  if (!match) return null;

  const capturedHash = match[1].toUpperCase();

  const activity = templates.activity_types.find(
    (entry) => entry.hash_prefix.toUpperCase() === capturedHash,
  );

  if (!activity) return null;

  return {
    hash: activity.hash_prefix.toUpperCase(),
    type: activity.id,
    rest: title.slice(match[0].length),
  };
}
