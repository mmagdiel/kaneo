import { useMutation, useQueryClient } from "@tanstack/react-query";
import createTasksBulk, {
  type BulkTaskPayload,
} from "@/fetchers/task/create-tasks-bulk";

function useCreateTasksBulk() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      projectId,
      tasks,
    }: {
      projectId: string;
      tasks: BulkTaskPayload[];
    }) => createTasksBulk({ projectId, tasks }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["tasks", variables.projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["project", variables.projectId],
      });
    },
  });
}

export default useCreateTasksBulk;
