import { createFileRoute } from "@tanstack/react-router";
import GlobalDashboardPage from "@/features/global-dashboard";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/global",
)({
  component: GlobalDashboardRoute,
});

function GlobalDashboardRoute() {
  return <GlobalDashboardPage />;
}
