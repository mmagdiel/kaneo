import { useTranslation } from "react-i18next";
import PendingReview from "@/features/global-dashboard/sections/pending-review";
import ReleasesThisWeek from "@/features/global-dashboard/sections/releases-this-week";
import SlackPanel from "@/features/global-dashboard/sections/slack-panel";
import StatusByClient from "@/features/global-dashboard/sections/status-by-client";
import TeamWorkload from "@/features/global-dashboard/sections/team-workload";
import useGlobalDashboardData from "@/hooks/queries/global-dashboard/use-global-dashboard-data";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";

function GlobalDashboardPage() {
  const { t } = useTranslation();
  const { data: workspace } = useActiveWorkspace();
  const workspaceId = workspace?.id ?? "";

  const { data, isLoading } = useGlobalDashboardData({ workspaceId });

  if (!workspace) return null;

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-lg font-semibold tracking-tight">
          {t("globalDashboard:title", { defaultValue: "Global" })}
        </h1>
        <p className="text-xs text-muted-foreground">
          {t("globalDashboard:subtitle", {
            defaultValue: workspace?.name ?? "Workspace overview",
          })}
        </p>
      </header>

      <StatusByClient
        clients={data.clients}
        workspaceId={workspaceId}
        isLoading={isLoading}
      />
      <PendingReview entries={data.pendingReviews} isLoading={isLoading} />
      <ReleasesThisWeek releases={data.releases} isLoading={isLoading} />
      <TeamWorkload entries={data.workload} isLoading={isLoading} />
      <SlackPanel channels={data.slackChannels} />
    </div>
  );
}

export default GlobalDashboardPage;
