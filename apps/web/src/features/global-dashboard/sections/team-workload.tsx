import { useTranslation } from "react-i18next";
import activityTemplates from "@/assets/activity-templates.json";
import type { WorkloadEntry } from "@/features/global-dashboard/lib/delay-detection";
import { workloadHealthToken } from "@/features/global-dashboard/lib/delay-detection";

type TeamWorkloadProps = {
  entries: WorkloadEntry[];
  isLoading: boolean;
};

function TeamWorkload({ entries, isLoading }: TeamWorkloadProps) {
  const { t } = useTranslation();

  const thresholds = {
    overloaded_warning: activityTemplates.overloaded_warning,
    overloaded_danger: activityTemplates.overloaded_danger,
  };

  if (isLoading) {
    return null;
  }

  return (
    <section>
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          {t("globalDashboard:sections.teamWorkload", {
            defaultValue: "Team Workload",
          })}
        </h2>
        <span className="text-xs text-muted-foreground">
          {t("globalDashboard:labels.thresholds", {
            defaultValue: `${thresholds.overloaded_danger}% <  Danger · ${thresholds.overloaded_warning}% < Warn`,
          })}
        </span>
      </header>

      <div className="space-y-2">
        {entries.map((entry) => {
          const fillPercent = Math.min(
            100,
            Math.round((entry.completedCount / entry.assignedCount) * 100),
          );
          const color = workloadHealthToken(fillPercent, thresholds);
          return (
            <div
              key={entry.userId}
              className="rounded-lg border border-border/60 bg-card px-4 py-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{entry.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {entry.description}
                  </p>
                </div>
                <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
                  <span
                    className="text-sm font-semibold"
                    title={t("globalDashboard:labels.assigned", {
                      defaultValue: "Completed this week",
                    })}
                  >
                    +{entry.completedCount}
                  </span>
                  <span
                    className="text-xs text-muted-foreground"
                    title={t("globalDashboard:labels.completedThisWeek", {
                      defaultValue: "Total tasks assigned",
                    })}
                  >
                    {t("globalDashboard:labels.completedThisWeekShort", {
                      defaultValue: "/{{count}} total",
                      count: entry.assignedCount,
                    })}
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${fillPercent}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default TeamWorkload;
