import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { ProjectWithTasks } from "@/types/project";
import ActivityCreateButton from "./activity-create-button";

afterEach(() => {
  cleanup();
});

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function makeProject(includeTodo: boolean): ProjectWithTasks {
  const columns = includeTodo
    ? [
        {
          id: "todo",
          slug: "to-do",
          name: "To Do",
          icon: null,
          position: 0,
          isFinal: false,
          tasks: [],
        },
      ]
    : [];
  return {
    id: "p1",
    workspaceId: "w1",
    name: "P",
    slug: "p",
    icon: null,
    description: null,
    createdAt: "2026-07-14T00:00:00.000Z",
    updatedAt: "2026-07-14T00:00:00.000Z",
    isPublic: false,
    archivedAt: null,
    columns,
    archivedTasks: [],
    plannedTasks: [],
  } as unknown as ProjectWithTasks;
}

describe("ActivityCreateButton", () => {
  it("renders enabled when project has a ToDo column", () => {
    render(<ActivityCreateButton project={makeProject(true)} />, {
      wrapper: makeWrapper(),
    });
    const button = screen.getByRole("button", { name: /new activity/i });
    expect(button).toBeInTheDocument();
    expect(button).not.toBeDisabled();
  });

  it("renders disabled when project is null", () => {
    render(<ActivityCreateButton project={null} />, {
      wrapper: makeWrapper(),
    });
    const buttons = screen.getAllByRole("button", { name: /new activity/i });
    expect(buttons.length).toBe(1);
    expect(buttons[0]).toBeDisabled();
  });

  it("renders disabled when project lacks a ToDo column", () => {
    render(<ActivityCreateButton project={makeProject(false)} />, {
      wrapper: makeWrapper(),
    });
    const buttons = screen.getAllByRole("button", { name: /new activity/i });
    expect(buttons.length).toBeGreaterThanOrEqual(1);
    expect(buttons[0]).toBeDisabled();
  });
});
