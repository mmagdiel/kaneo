import { describe, expect, it } from "vitest";
import { listActivityEntries } from "./list-entries";
import type { ActivityTemplates } from "./schema";

const baseTemplates: ActivityTemplates = {
  version: "test",
  meta: {},
  spring_period: "weekly",
  overloaded_warning: 4,
  overloaded_danger: 6,
  team: {
    follow_up: { name: "F", kaneo_user_id: "f-id", desc: "" },
  },
  columns: {},
  activity_types: [
    {
      id: "reel",
      name: "Reel",
      icon: "🎬",
      hash_prefix: "REEL",
      kaneo_label_color: "#000",
      default_priority: "high",
      has_modality: false,
    },
    {
      id: "carousel",
      name: "Carousel",
      icon: "🖼️",
      hash_prefix: "CAR",
      kaneo_label_color: "#000",
      default_priority: "medium",
      has_modality: true,
    },
  ],
  general_activities: [
    {
      id: "brief",
      name: "Brief",
      icon: "📋",
      hash_prefix: "BRI",
      kaneo_label_color: "#000",
      recurrence: ["once"],
      recurring: false,
      deliverable: "",
      role: "creative",
      default_priority: "medium",
      duration_days: 1,
    },
  ],
};

describe("listActivityEntries", () => {
  it("returns a flat array with source tags", () => {
    const result = listActivityEntries(baseTemplates);
    const ids = result.map((e) => e.id);
    expect(ids).toContain("reel");
    expect(ids).toContain("carousel");
    expect(ids).toContain("brief");
    const sources = new Set(result.map((e) => e.source));
    expect(sources.has("activity_type")).toBe(true);
    expect(sources.has("general_activity")).toBe(true);
  });

  it("sorts entries by id ascending", () => {
    const result = listActivityEntries(baseTemplates);
    const ids = result.map((e) => e.id);
    const sorted = [...ids].sort((a, b) => a.localeCompare(b));
    expect(ids).toEqual(sorted);
  });

  it("returns identical ordering on repeated calls", () => {
    const first = listActivityEntries(baseTemplates).map((e) => e.id);
    const second = listActivityEntries(baseTemplates).map((e) => e.id);
    expect(first).toEqual(second);
  });
});
