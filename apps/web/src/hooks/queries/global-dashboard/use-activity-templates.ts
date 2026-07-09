import { useQuery } from "@tanstack/react-query";
import activityTemplates from "@/assets/activity-templates.json";

/**
 * Expose the static `activity-templates.json` blob via React Query.
 *
 * The file is bundled at build time and never changes, so we use
 * `staleTime: Infinity` to skip any refetch logic. Wrapping it in
 * `useQuery` keeps the rest of the dashboard reading data through the
 * same hook surface — easier to swap for a real fetcher in the future.
 */
function useActivityTemplates() {
  return useQuery({
    queryKey: ["activity-templates"],
    queryFn: () => activityTemplates,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export default useActivityTemplates;
