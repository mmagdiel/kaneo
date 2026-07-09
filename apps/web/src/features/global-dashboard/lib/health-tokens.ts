/**
 * Brand palette tokens for the Global dashboard.
 *
 * Used for status badges, left borders, and workload bars. Kept as raw hex
 * constants so they can be applied via inline `style={{ ... }}` where Tailwind
 * utilities do not reach (e.g. dynamic border-left-color).
 */
export const HEALTH_OK = "#639922";
export const HEALTH_WARN = "#EF9F27";
export const HEALTH_CRIT = "#E24B4A";

export type HealthToken =
  | typeof HEALTH_OK
  | typeof HEALTH_WARN
  | typeof HEALTH_CRIT;
