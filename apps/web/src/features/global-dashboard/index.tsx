import { useTranslation } from "react-i18next";
import Layout from "@/components/common/layout";
import PageTitle from "@/components/page-title";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import PendingReview from "@/features/global-dashboard/sections/pending-review";
import ReleasesThisWeek from "@/features/global-dashboard/sections/releases-this-week";
// import SlackPanel from "@/features/global-dashboard/sections/slack-panel";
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
    <>
      <PageTitle
        title={t("globalDashboard:title", { defaultValue: "Global" })}
        hideAppName
      />
      <Layout>
        <Layout.Header>
          <div className="flex items-center gap-1 w-full">
            <SidebarTrigger className="-ml-1 h-6 w-6" />
            <Separator
              orientation="vertical"
              className="mx-1.5 data-[orientation=vertical]:h-2.5"
            />
            <h1 className="text-xs text-card-foreground">
              {t("globalDashboard:title", { defaultValue: "Global" })}
            </h1>
          </div>
        </Layout.Header>
        <Layout.Content>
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
            <PendingReview
              entries={data.pendingReviews}
              isLoading={isLoading}
            />
            <ReleasesThisWeek releases={data.releases} isLoading={isLoading} />
            <TeamWorkload entries={data.workload} isLoading={isLoading} />
            {/*
              <SlackPanel channels={data.slackChannels} />
            */}
          </div>
        </Layout.Content>
      </Layout>
    </>
  );
}

export default GlobalDashboardPage;
