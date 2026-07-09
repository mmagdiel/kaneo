import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ClientDashboardEntry } from "@/hooks/queries/global-dashboard/use-global-dashboard-data";

type StatusByClientProps = {
  clients: ClientDashboardEntry[];
  workspaceId: string;
  isLoading: boolean;
};

const STATUS_LABEL_KEY: Record<ClientDashboardEntry["status"], string> = {
  on_time: "On Time",
  at_risk: "At Risk",
  delayed: "Delayed",
};

function StatusByClient({
  clients,
  workspaceId,
  isLoading,
}: StatusByClientProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <section className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </section>
    );
  }

  if (clients.length === 0) {
    return (
      <section className="rounded-lg border border-dashed border-border/60 bg-card/40 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {t("globalDashboard:empty.clients", {
            defaultValue: "No clients in this workspace yet.",
          })}
        </p>
      </section>
    );
  }

  const handleClick = (projectId: string) => {
    navigate({
      to: "/dashboard/workspace/$workspaceId/project/$projectId/board",
      params: { workspaceId, projectId },
    });
  };

  return (
    <section>
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          {t("globalDashboard:sections.statusByClient", {
            defaultValue: "Status by Client",
          })}
        </h2>
        <span className="text-xs text-muted-foreground">
          {clients.length}{" "}
          {t("globalDashboard:labels.projects", { defaultValue: "projects" })}
        </span>
      </header>

      <div className="grid max-h-[420px] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3 pr-1">
        {clients.map((client) => (
          <button
            key={client.projectId}
            type="button"
            onClick={() => handleClick(client.projectId)}
            className="group relative flex flex-col items-start gap-2 rounded-lg border border-border/60 bg-card px-4 py-3 text-left transition-colors hover:border-border hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ borderLeftWidth: 4, borderLeftColor: client.statusColor }}
          >
            <div className="flex w-full items-start justify-between gap-2">
              <span className="text-sm font-medium leading-tight">
                {client.projectName}
              </span>
              <span
                className="rounded-sm px-1.5 py-0.5 text-[11px] font-medium"
                style={{
                  color: client.statusColor,
                  backgroundColor: `${client.statusColor}1A`,
                }}
              >
                {STATUS_LABEL_KEY[client.status]}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              {client.statusLine || `${client.totalTasks} tasks`}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default StatusByClient;
