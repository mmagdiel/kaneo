import { and, eq, max } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { columnTable, taskTable } from "../../database/schema";
import { publishEvent } from "../../events";
import getNextTaskNumber from "./get-next-task-number";

export type BulkTaskInput = {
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
  currentUserId,
}: {
  projectId: string;
  tasks: BulkTaskInput[];
  currentUserId?: string;
}) {
  const todoColumn = await db.query.columnTable.findFirst({
    where: and(
      eq(columnTable.projectId, projectId),
      eq(columnTable.slug, "to-do"),
      eq(columnTable.isFinal, false),
    ),
  });

  if (!todoColumn) {
    throw new HTTPException(400, {
      message:
        "Project must have a column with slug 'to-do' and isFinal=false to receive activity subtasks.",
    });
  }

  const todoColumnId = todoColumn.id;
  const todoColumnSlug = todoColumn.slug;

  const created = await db.transaction(async (tx) => {
    let nextTaskNumber = await getNextTaskNumber(projectId);

    const [maxPositionResult] = await tx
      .select({ maxPosition: max(taskTable.position) })
      .from(taskTable)
      .where(
        and(
          eq(taskTable.projectId, projectId),
          eq(taskTable.columnId, todoColumnId),
        ),
      );

    let nextPosition = (maxPositionResult?.maxPosition ?? 0) + 1;

    const inserted: Array<typeof taskTable.$inferSelect> = [];

    for (const taskData of tasks) {
      const [row] = await tx
        .insert(taskTable)
        .values({
          projectId,
          userId: taskData.userId || null,
          title: taskData.title,
          status: todoColumnSlug,
          columnId: todoColumnId,
          startDate: taskData.startDate ? new Date(taskData.startDate) : null,
          dueDate: taskData.dueDate ? new Date(taskData.dueDate) : null,
          description: taskData.description || "",
          priority: taskData.priority || "no-priority",
          number: ++nextTaskNumber,
          position: nextPosition++,
        })
        .returning();

      if (!row) {
        throw new HTTPException(500, {
          message: "Bulk task creation failed",
        });
      }

      inserted.push(row);
    }

    return inserted;
  });

  for (const row of created) {
    await publishEvent("task.created", {
      ...row,
      taskId: row.id,
      userId: row.userId ?? "",
      currentUserId: currentUserId ?? "",
      type: "create",
      content: "created from activity template",
    });
  }

  return { created };
}

export default createTasksBulk;
