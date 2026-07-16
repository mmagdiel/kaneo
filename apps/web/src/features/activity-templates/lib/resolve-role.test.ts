import { describe, expect, it } from "vitest";
import { MissingFollowUpError, resolveRoleToUserId } from "./resolve-role";
import type { TeamMap } from "./schema";

const team: TeamMap = {
  creative: { name: "C", kaneo_user_id: "creative-id", desc: "" },
  community: { name: "Y", kaneo_user_id: "community-id", desc: "" },
  follow_up: { name: "F", kaneo_user_id: "follow-up-id", desc: "" },
};

describe("resolveRoleToUserId", () => {
  it("resolves a known role directly", () => {
    expect(resolveRoleToUserId("creative", team)).toBe("creative-id");
  });

  it("maps client_rel to community (semantic alias)", () => {
    expect(resolveRoleToUserId("client_rel", team)).toBe("community-id");
  });

  it("falls back to follow_up when the role is unknown", () => {
    expect(resolveRoleToUserId("junior_edition", team)).toBe("follow-up-id");
  });

  it("throws MissingFollowUpError when team has no follow_up", () => {
    const noFallback: TeamMap = {
      creative: { name: "C", kaneo_user_id: "creative-id", desc: "" },
    };
    expect(() => resolveRoleToUserId("junior_edition", noFallback)).toThrow(
      MissingFollowUpError,
    );
  });
});
