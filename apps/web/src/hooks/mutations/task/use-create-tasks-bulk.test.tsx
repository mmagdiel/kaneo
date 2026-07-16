import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/fetchers/task/create-tasks-bulk", () => ({
  default: vi.fn(),
}));

import createTasksBulk from "@/fetchers/task/create-tasks-bulk";
import useCreateTasksBulk from "./use-create-tasks-bulk";

const mockedCreateTasksBulk = vi.mocked(createTasksBulk);

function createWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useCreateTasksBulk", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it("invalidates tasks and project query keys on success", async () => {
    mockedCreateTasksBulk.mockResolvedValue({
      created: [{ id: "t1" }, { id: "t2" }],
    });

    queryClient.setQueryData(["tasks", "p1"], []);
    queryClient.setQueryData(["project", "p1"], { id: "p1" });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useCreateTasksBulk(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        projectId: "p1",
        tasks: [{ title: "a" }, { title: "b" }],
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["tasks", "p1"],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["project", "p1"],
      });
    });
  });

  it("propagates errors when the fetcher rejects", async () => {
    mockedCreateTasksBulk.mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => useCreateTasksBulk(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          projectId: "p1",
          tasks: [{ title: "a" }],
        }),
      ).rejects.toThrow("boom");
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
  });

  it("calls the fetcher with the projectId and tasks array", async () => {
    mockedCreateTasksBulk.mockResolvedValue({ created: [] });

    const { result } = renderHook(() => useCreateTasksBulk(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        projectId: "p9",
        tasks: [{ title: "x" }, { title: "y" }],
      });
    });

    expect(mockedCreateTasksBulk).toHaveBeenCalledWith({
      projectId: "p9",
      tasks: [{ title: "x" }, { title: "y" }],
    });
  });
});
