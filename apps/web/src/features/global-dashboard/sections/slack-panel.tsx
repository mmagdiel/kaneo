import { useTranslation } from "react-i18next";
import type { SlackChannel } from "@/hooks/queries/global-dashboard/use-global-dashboard-data";

type SlackPanelProps = {
  channels: SlackChannel[];
};

function SlackPanel({ channels }: SlackPanelProps) {
  const { t } = useTranslation();

  return (
    <section>
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          {t("globalDashboard:sections.slackPanel", {
            defaultValue: "Slack Panel",
          })}
        </h2>
        <span className="text-xs text-muted-foreground">
          {t("globalDashboard:labels.reference", { defaultValue: "Reference" })}
        </span>
      </header>

      <div className="rounded-lg border border-border/60 bg-card">
        <ul className="divide-y">
          {channels.map((channel) => (
            <li
              key={channel.channel}
              className="flex items-start justify-between gap-4 px-4 py-2.5"
            >
              <code className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs">
                {channel.channel}
              </code>
              <span className="text-right text-xs text-muted-foreground">
                {channel.description}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default SlackPanel;
