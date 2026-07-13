import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import activityTemplates from "@/assets/activity-templates.json";
import type { ActivityTemplatesSubset } from "@/features/global-dashboard/lib/activity-hash";
import { parseActivityHash } from "@/features/global-dashboard/lib/activity-hash";
import type {
  ClientSummary,
  ColumnRole,
  ReleaseEntry,
  TaskStatus,
  TemplatesSubset,
  WorkloadEntry,
} from "@/features/global-dashboard/lib/delay-detection";
import {
  aggregatedRelease,
  aggregatedWorkload,
  classifyClient,
  classifyColumn,
  healthTokenFor,
  resolveSpringPeriod,
} from "@/features/global-dashboard/lib/delay-detection";
import getTasks from "@/fetchers/task/get-tasks";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";

export type SlackChannel = {
  channel: string;
  description: string;
};

export type PendingReviewEntry = {
  task: Task;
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
 * The hook owns the only `useQueries` call in this feature: one task fetch
 * per project runs in parallel via `GET /task/tasks/{projectId}`, which
 * returns columns-with-tasks, `archivedTasks`, `plannedTasks`, and the
 * `labels[]`/`externalLinks[]` we need for richer rendering. We derive the
 * project's `isFinal` column ids from that same response, eliminating the
 * separate column fetch.
 */
function useGlobalDashboardData({ workspaceId }: { workspaceId: string }) {
  const projectsQuery = useGetProjects({ workspaceId });

  const projectEntries = (projectsQuery.data ?? []) as Array<{
    id: string;
    name: string;
  }>;
  const projectIds = useMemo(
    () => projectEntries.map((project) => project.id),
    [projectEntries],
  );

  const projectTasksQueries = useQueries({
    queries: projectIds.map((projectId) => ({
      queryKey: ["project-tasks", projectId],
      queryFn: () => getTasks(projectId) as Promise<ProjectWithTasks>,
      enabled: !!projectId,
    })),
  });

  const isLoading =
    projectsQuery.isLoading ||
    projectTasksQueries.some((query) => query.isLoading);

  const payload = useMemo<GlobalDashboardPayload>(() => {
    const templates = activityTemplates as unknown as TemplatesSubset;
    const activityTemplateSubset =
      activityTemplates as unknown as ActivityTemplatesSubset;

    const now = new Date();
    const period = resolveSpringPeriod(now, templates.spring_period);
    const implicitDueDate = period.end;

    // Harvest isFinal column ids and full task lists per project. The
    // `getTasks` response already groups tasks by column, so we tag each
    // task with its column id during aggregation — `classifyTask` and
    // `aggregatedRelease` then check `task.columnId` against the project's
    // `isFinal` set, exactly like the previous column-based flow.
    const isFinalColumnIdsByProject = new Map<string, Set<string>>();
    const tasksByProjectId = new Map<string, Task[]>();

    projectEntries.forEach((project, index) => {
      const query = projectTasksQueries[index];
      const data = (query?.data ?? null) as ProjectWithTasks | null;

      const isFinalIds = new Set<string>();
      const tasks: Task[] = [];

      if (data) {
        for (const column of data.columns) {
          if (column.isFinal) isFinalIds.add(column.id);
          for (const task of column.tasks) {
            tasks.push({ ...task, columnId: column.id });
          }
        }
        for (const task of data.archivedTasks) {
          tasks.push({ ...task, columnId: "archived" });
        }
        for (const task of data.plannedTasks) {
          tasks.push({ ...task, columnId: "planned" });
        }
      }

      isFinalColumnIdsByProject.set(project.id, isFinalIds);
      tasksByProjectId.set(project.id, tasks);
    });

    const clientNameByProjectId = new Map<string, string>(
      projectEntries.map((project) => [project.id, project.name]),
    );

    // 1. Clients.
    const clients: ClientDashboardEntry[] = projectEntries.map((project) => {
      const projectFinal =
        isFinalColumnIdsByProject.get(project.id) ?? new Set<string>();
      const tasks = tasksByProjectId.get(project.id) ?? [];
      const { status, summary } = classifyClient(tasks, {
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
    for (const project of projectEntries) {
      const tasks = tasksByProjectId.get(project.id) ?? [];
      for (const task of tasks) {
        const clientKeywords = ["client", "cliente"];
        const role: ColumnRole = classifyColumn(task.status ?? "");

        if (role !== "review" && role !== "block") continue;
        const isTagClient = task.labels?.some((item) =>
          clientKeywords.includes(item?.name?.toLowerCase()),
        );

        if (!isTagClient) continue;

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
    for (const project of projectEntries) {
      const projectFinal =
        isFinalColumnIdsByProject.get(project.id) ?? new Set<string>();
      const tasks = tasksByProjectId.get(project.id) ?? [];
      releases.push(...aggregatedRelease(tasks, releasesContext, projectFinal));
    }

    // 4. Workload.
    const allTasks = projectEntries.flatMap(
      (project) => tasksByProjectId.get(project.id) ?? [],
    );
    // Union of every project's isFinal column ids so the workload aggregation
    // can detect "completed this period" without knowing about per-project
    // state. Column ids are cuid2 strings and unique across projects in
    // practice.
    const allFinalColumnIds = new Set<string>();
    for (const ids of isFinalColumnIdsByProject.values()) {
      for (const id of ids) allFinalColumnIds.add(id);
    }
    const workload = aggregatedWorkload(
      allTasks,
      templates,
      period,
      allFinalColumnIds,
    );

    return {
      clients,
      pendingReviews,
      releases,
      workload,
      slackChannels: SLACK_CHANNELS,
    };
  }, [projectEntries, projectTasksQueries]);

  return { data: payload, isLoading };
}

export default useGlobalDashboardData;
