import { client } from "@kaneo/libs";

export type BulkTaskPayload = {
  title: string;
  description?: string;
  userId?: string;
  priority?: string;
  startDate?: string | null;
  dueDate?: string | null;
};

async function createTasksBulk({
  projectId,
  tasks,
}: {
  projectId: string;
  tasks: BulkTaskPayload[];
}) {
  const response = await client.task["bulk-create"][":projectId"].$post({
    param: { projectId },
    json: { tasks },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error);
  }

  const data = await response.json();
  return data;
}

export default createTasksBulk;
