import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import db, { schema } from "../../../apps/api/src/database";
import { createApp } from "../../../apps/api/src/index";
import { mockAuthenticatedSession } from "../helpers/auth";
import { resetTestDatabase } from "../helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "../helpers/fixtures";

describe("API integration: bulk task creation", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("creates three tasks atomically in the project's to-do column", async () => {
    const member = await createWorkspaceMember();
    const { project, columns } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });

    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request(`/api/task/bulk-create/${project.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tasks: [
          {
            title: "Subtask 1",
            description: "Desc 1",
            userId: member.user.id,
            priority: "high",
            dueDate: new Date(Date.now() + 86_400_000).toISOString(),
          },
          {
            title: "Subtask 2",
            description: "Desc 2",
            userId: member.user.id,
            priority: "medium",
          },
          {
            title: "Subtask 3",
            description: "Desc 3",
            userId: member.user.id,
            priority: "low",
          },
        ],
      }),
    });

    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      created: Array<{
        id: string;
        title: string;
        status: string;
        columnId: string;
        projectId: string;
        priority: string;
      }>;
    };

    expect(payload.created).toHaveLength(3);
    expect(payload.created.map((t) => t.title)).toEqual([
      "Subtask 1",
      "Subtask 2",
      "Subtask 3",
    ]);
    for (const t of payload.created) {
      expect(t.status).toBe("to-do");
      expect(t.columnId).toBe(columns.todo.id);
      expect(t.projectId).toBe(project.id);
    }
  });

  it("rolls back the batch when one task references a non-existent user", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });

    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request(`/api/task/bulk-create/${project.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tasks: [
          { title: "Valid", userId: member.user.id },
          { title: "Invalid", userId: "user-does-not-exist" },
          { title: "Also Valid", userId: member.user.id },
        ],
      }),
    });

    expect(response.status).toBe(500);

    const remaining = await db.query.taskTable.findMany({
      where: eq(schema.taskTable.projectId, project.id),
    });
    expect(remaining).toHaveLength(0);
  });

  it("rejects an empty tasks array with 400", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });

    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request(`/api/task/bulk-create/${project.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tasks: [] }),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 with the expected message when the project lacks a to-do column", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });

    // Remove the to-do column outright (no tasks in it yet)
    await db
      .delete(schema.columnTable)
      .where(eq(schema.columnTable.projectId, project.id));

    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request(`/api/task/bulk-create/${project.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tasks: [{ title: "Should fail", userId: member.user.id }],
      }),
    });

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toMatch(
      /column with slug 'to-do' and isFinal=false/,
    );

    const remaining = await db.query.taskTable.findMany({
      where: eq(schema.taskTable.projectId, project.id),
    });
    expect(remaining).toHaveLength(0);
  });

  it("returns 400 when the project's to-do column is marked Final", async () => {
    const member = await createWorkspaceMember();
    const { project, columns } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });

    await db
      .update(schema.columnTable)
      .set({ isFinal: true })
      .where(eq(schema.columnTable.id, columns.todo.id));

    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request(`/api/task/bulk-create/${project.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tasks: [{ title: "Should fail", userId: member.user.id }],
      }),
    });

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toMatch(
      /column with slug 'to-do' and isFinal=false/,
    );

    const remaining = await db.query.taskTable.findMany({
      where: eq(schema.taskTable.projectId, project.id),
    });
    expect(remaining).toHaveLength(0);
  });
});
