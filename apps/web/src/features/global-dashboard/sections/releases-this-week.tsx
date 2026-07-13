import { useTranslation } from "react-i18next";
import type { ReleaseEntry } from "@/features/global-dashboard/lib/delay-detection";
import { formatDateShort } from "@/lib/format";

type ReleasesThisWeekProps = {
  releases: ReleaseEntry[];
  isLoading: boolean;
};

const BADGE_STYLES: Record<string, { color: string; bg: string }> = {
  "Not Started": { color: "#6B7280", bg: "#6B72801A" },
  Editing: { color: "#1F6FEB", bg: "#1F6FEB1A" },
  Reviewing: { color: "#EF9F27", bg: "#EF9F271A" },
};

function ReleasesThisWeek({ releases, isLoading }: ReleasesThisWeekProps) {
  const { t } = useTranslation();

  if (isLoading) {
    return null;
  }

  return (
    <section>
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          {t("globalDashboard:sections.releasesThisWeek", {
            defaultValue: "Releases This Week",
          })}
        </h2>
        <span className="text-xs text-muted-foreground">
          {releases.length}{" "}
          {t("globalDashboard:labels.releases", { defaultValue: "releases" })}
        </span>
      </header>

      {releases.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-card/40 p-6 text-center text-sm text-muted-foreground">
          {t("globalDashboard:empty.releasesThisWeek", {
            defaultValue: "No releases scheduled for this week.",
          })}
        </div>
      ) : (
        <ul className="divide-y rounded-lg border border-border/60 bg-card">
          {releases.map((release) => {
            const badge = release.badge ? BADGE_STYLES[release.badge] : null;
            return (
              <li
                key={`${release.projectId}-${release.taskId}`}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {release.task.title}
                  </p>
                  {badge ? (
                    <span
                      className="shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-medium"
                      style={{ color: badge.color, backgroundColor: badge.bg }}
                    >
                      {release.badge}
                    </span>
                  ) : null}
                  <p className="truncate text-xs text-muted-foreground">
                    {release.clientName}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDateShort(release.dueDate.toISOString())}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default ReleasesThisWeek;
