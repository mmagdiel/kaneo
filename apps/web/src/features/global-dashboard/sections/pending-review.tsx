import { useTranslation } from "react-i18next";
import type { PendingReviewEntry } from "@/hooks/queries/global-dashboard/use-global-dashboard-data";
import { formatDateShort } from "@/lib/format";

type PendingReviewProps = {
  entries: PendingReviewEntry[];
  isLoading: boolean;
};

function PendingReview({ entries, isLoading }: PendingReviewProps) {
  const { t } = useTranslation();

  if (isLoading) {
    return null;
  }

  return (
    <section>
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          {t("globalDashboard:sections.pendingReview", {
            defaultValue: "Pending Review",
          })}
        </h2>
        <span className="text-xs text-muted-foreground">
          {entries.length}{" "}
          {t("globalDashboard:labels.tasks", { defaultValue: "tasks" })}
        </span>
      </header>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-card/40 p-6 text-center text-sm text-muted-foreground">
          {t("globalDashboard:empty.pendingReview", {
            defaultValue: "No tasks pending client review.",
          })}
        </div>
      ) : (
        <ul className="divide-y rounded-lg border border-border/60 bg-card">
          {entries.map((entry) => (
            <li
              key={`${entry.projectId}-${entry.task.id}`}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {entry.task.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {entry.projectName}
                </p>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatDateShort(entry.updatedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default PendingReview;
