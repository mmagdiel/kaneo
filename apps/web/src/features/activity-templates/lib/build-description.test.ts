import { describe, expect, it } from "vitest";
import { buildSubtaskDescription } from "./build-description";
import type { Subtask } from "./schema";

const fullSubtask: Subtask = {
  id: "edition",
  name: "Edition",
  role: "editor",
  duration_days: 3,
  client_must_approve: true,
  blocks: ["frontpage"],
};

const minimalSubtask: Subtask = {
  id: "publication",
  name: "Publication",
  role: "community",
  duration_days: 1,
};

describe("buildSubtaskDescription", () => {
  it("includes every relevant field for a full subtask", () => {
    const desc = buildSubtaskDescription(
      fullSubtask,
      "Reel - Your make up",
      "REEL",
    );
    expect(desc).toContain("Activity: Reel - Your make up");
    expect(desc).toContain("Role: editor");
    expect(desc).toContain("Duration: 3 day(s)");
    expect(desc).toContain("Requires client approval");
    expect(desc).toContain("Blocks: frontpage");
    expect(desc).toContain("Hash: #REEL");
  });

  it("omits optional flags when false / empty", () => {
    const desc = buildSubtaskDescription(minimalSubtask, "Reel", "REEL");
    expect(desc).not.toContain("Requires client approval");
    expect(desc).not.toContain("Requires client submission");
    expect(desc).not.toContain("Blocks:");
  });

  it("falls back to '(none)' when no hash is supplied", () => {
    const desc = buildSubtaskDescription(minimalSubtask, "Brief", "");
    expect(desc).toContain("Hash: (none)");
  });

  it("includes the client_must_submit flag when true", () => {
    const sub: Subtask = {
      ...minimalSubtask,
      client_must_submit: true,
    };
    const desc = buildSubtaskDescription(sub, "Branding", "BRAND");
    expect(desc).toContain("Requires client submission");
  });
});
