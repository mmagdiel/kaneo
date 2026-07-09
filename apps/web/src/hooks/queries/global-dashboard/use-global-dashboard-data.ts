import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import activityTemplates from "@/assets/activity-templates.json";
import type { ActivityTemplatesSubset } from "@/features/global-dashboard/lib/activity-hash";
import { parseActivityHash } from "@/features/global-dashboard/lib/activity-hash";
import {
  aggregatedRelease,
  aggregatedWorkload,
  type ClientSummary,
  type ColumnRole,
  classifyClient,
  classifyColumn,
  healthTokenFor,
  type ReleaseEntry,
  resolveSpringPeriod,
  type TaskStatus,
  type TemplatesSubset,
  type WorkloadEntry,
} from "@/features/global-dashboard/lib/delay-detection";
import getColumns from "@/fetchers/column/get-columns";
import useGetProjects from "@/hooks/queries/project/use-get-projects";

type ColumnRow = {
  id: string;
  name: string;
  slug: string;
  isFinal: boolean;
  position?: number;
};

type ProjectWithTasks = {
  id: string;
  name: string;
  tasks: import("@/types/task").default[];
};

export type SlackChannel = {
  channel: string;
  description: string;
};

export type PendingReviewEntry = {
  task: import("@/types/task").default;
  projectId: string;
  projectName: string;
  updatedAt: string;
};

export type ClientDashboardEntry = {
  projectId: string;
  projectName: string;
  status: TaskStatus;
  statusColor: string;
  statusLine: string;
  totalTasks: number;
  summary: ClientSummary;
};

export type GlobalDashboardPayload = {
  clients: ClientDashboardEntry[];
  pendingReviews: PendingReviewEntry[];
  releases: ReleaseEntry[];
  workload: WorkloadEntry[];
  slackChannels: SlackChannel[];
};

const SLACK_CHANNELS: SlackChannel[] = [
  { channel: "#briefs", description: "Client submits a brief." },
  {
    channel: "#validations",
    description:
      "Client approval requested (any subtask with client_must_approve).",
  },
  { channel: "#posts", description: "Content published." },
  { channel: "#overdue", description: "Task becomes delayed." },
  {
    channel: "#team-general",
    description: "Anything not covered by the above.",
  },
];

/**
 * Compose every input the Global dashboard renders: clients (with health
 * rollup), pending reviews, releases-this-week, and per-team workload.
 *
 * The hook owns the only `useQueries` call in this feature: one column
 * fetch per project runs in parallel so the projects-with-tasks fetch
 * dominates the wall clock.
 */
function useGlobalDashboardData({ workspaceId }: { workspaceId: string }) {
  const projectsQuery = useGetProjects({ workspaceId });

  const projects = (projectsQuery.data ?? []) as unknown as ProjectWithTasks[];
  const projectIds = useMemo(
    () => projects.map((project) => project.id),
    [projects],
  );

  const columnsQueries = useQueries({
    queries: projectIds.map((projectId) => ({
      queryKey: ["columns", projectId],
      queryFn: () => getColumns(projectId) as Promise<ColumnRow[]>,
      enabled: !!projectId,
    })),
  });

  const isLoading =
    projectsQuery.isLoading || columnsQueries.some((query) => query.isLoading);

  const payload = useMemo<GlobalDashboardPayload>(() => {
    const templates = activityTemplates as unknown as TemplatesSubset;
    const activityTemplateSubset =
      activityTemplates as unknown as ActivityTemplatesSubset;

    const now = new Date();
    const period = resolveSpringPeriod(now, templates.spring_period);
    const implicitDueDate = period.end;

    // Harvest isFinal column ids per project, plus a single set across all
    // projects for release aggregation.
    const isFinalColumnIdsByProject = new Map<string, Set<string>>();
    projects.forEach((project, index) => {
      const projectIsFinal = new Set<string>();
      const query = columnsQueries[index];
      const columns = (query?.data ?? []) as ColumnRow[];
      for (const column of columns) {
        if (column.isFinal) projectIsFinal.add(column.id);
      }
      isFinalColumnIdsByProject.set(project.id, projectIsFinal);
    });

    const clientNameByProjectId = new Map<string, string>(
      projects.map((project) => [project.id, project.name]),
    );

    // 1. Clients.
    const clients: ClientDashboardEntry[] = projects.map((project) => {
      const projectFinal =
        isFinalColumnIdsByProject.get(project.id) ?? new Set<string>();
      const { status, summary } = classifyClient(project.tasks, {
        now,
        isFinalColumnIds: projectFinal,
        implicitDueDate,
      });

      const statusParts: string[] = [];
      if (summary.delayed) statusParts.push(`${summary.delayed} delayed`);
      if (summary.at_risk) statusParts.push(`${summary.at_risk} at risk`);
      if (summary.on_time && !statusParts.length) {
        statusParts.push(`${summary.on_time} on time`);
      }

      return {
        projectId: project.id,
        projectName: project.name,
        status,
        statusColor: healthTokenFor(status),
        statusLine: statusParts.join(", "),
        totalTasks: summary.total,
        summary,
      };
    });

    // 2. Pending reviews: tasks in a review/block column where the activity
    //    template declares any `client_must_approve` subtask.
    const pendingReviews: PendingReviewEntry[] = [];
    for (const project of projects) {
      for (const task of project.tasks) {
        const role: ColumnRole = classifyColumn(task.status ?? "");
        if (role !== "review" && role !== "block") continue;

        const parsed = parseActivityHash(
          task.title ?? "",
          activityTemplateSubset,
        );
        if (!parsed) continue;

        const activityType = findActivityType(
          activityTemplateSubset,
          parsed.hash,
        );
        if (!activityType) continue;
        if (!hasClientMustApproveSubtask(activityType)) continue;

        pendingReviews.push({
          task,
          projectId: project.id,
          projectName: project.name,
          updatedAt: task.updatedAt ?? task.createdAt,
        });
      }
    }
    pendingReviews.sort((a, b) => {
      const aTime = new Date(a.updatedAt).getTime();
      const bTime = new Date(b.updatedAt).getTime();
      return bTime - aTime;
    });

    // 3. Releases this period.
    const releasesContext = {
      now,
      period,
      clientNameByProjectId,
      parseActivityHash: (title: string) => {
        const parsed = parseActivityHash(title, activityTemplateSubset);
        return parsed ? `${parsed.hash}-${parsed.rest.trim()}` : null;
      },
    };

    // Aggregate releases across all projects, applying each project's own
    // isFinal column ids.
    const releases: ReleaseEntry[] = [];
    for (const project of projects) {
      const projectFinal =
        isFinalColumnIdsByProject.get(project.id) ?? new Set<string>();
      releases.push(
        ...aggregatedRelease(project.tasks, releasesContext, projectFinal),
      );
    }

    // 4. Workload.
    const allTasks = projects.flatMap((project) => project.tasks);
    const workload = aggregatedWorkload(allTasks, templates, period);

    return {
      clients,
      pendingReviews,
      releases,
      workload,
      slackChannels: SLACK_CHANNELS,
    };
  }, [projects, columnsQueries]);

  return { data: payload, isLoading };
}

function findActivityType(templates: ActivityTemplatesSubset, hash: string) {
  return templates.activity_types.find(
    (type) => type.hash_prefix.toUpperCase() === hash.toUpperCase(),
  );
}

function hasClientMustApproveSubtask(activityType: unknown): boolean {
  if (!activityType || typeof activityType !== "object") return false;
  const record = activityType as Record<string, unknown>;
  const candidates: unknown[] = [
    record.modalities,
    (record as { subtasks?: unknown }).subtasks,
  ];
  return candidates.some((candidate) => visitSubtasks(candidate));
}

function visitSubtasks(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((entry) => visitSubtasks(entry));
  }
  const record = value as Record<string, unknown>;
  if (record.client_must_approve === true) return true;
  for (const entry of Object.values(record)) {
    if (visitSubtasks(entry)) return true;
  }
  return false;
}

export default useGlobalDashboardData;
