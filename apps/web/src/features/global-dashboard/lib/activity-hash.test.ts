import { describe, expect, it } from "vitest";
import type { ActivityTemplatesSubset } from "./activity-hash";
import { parseActivityHash } from "./activity-hash";

const templates: ActivityTemplatesSubset = {
  activity_types: [
    { id: "reel", hash_prefix: "REEL" },
    { id: "carousel", hash_prefix: "CAR" },
    { id: "post", hash_prefix: "POST" },
    { id: "story", hash_prefix: "STORY" },
  ],
};

describe("parseActivityHash", () => {
  it("extracts the REEL hash from a valid title", () => {
    const result = parseActivityHash("#REEL-GLO-5 - Hero video", templates);
    expect(result).toEqual({
      hash: "REEL",
      type: "reel",
      rest: "GLO-5 - Hero video",
    });
  });

  it("is case-insensitive on the prefix", () => {
    const result = parseActivityHash("#car-can-1", templates);
    expect(result).toEqual({
      hash: "CAR",
      type: "carousel",
      rest: "can-1",
    });
  });

  it("returns null when the hash is unknown", () => {
    expect(parseActivityHash("#XYZ-123", templates)).toBeNull();
  });

  it("returns null when the title has no leading hash", () => {
    expect(parseActivityHash("Some random task", templates)).toBeNull();
  });

  it("returns null for an empty title", () => {
    expect(parseActivityHash("", templates)).toBeNull();
  });

  it("returns null when the prefix is too short or too long", () => {
    expect(parseActivityHash("#A-1", templates)).toBeNull();
    expect(parseActivityHash("#TOOLONG-1", templates)).toBeNull();
  });
});
