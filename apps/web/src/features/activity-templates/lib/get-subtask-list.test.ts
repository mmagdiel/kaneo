import { describe, expect, it } from "vitest";
import { getSubtaskList } from "./get-subtask-list";
import type { ActivityType, GeneralActivity } from "./schema";

const reelModalityActivity: ActivityType = {
  id: "reel",
  name: "Reel",
  icon: "🎬",
  hash_prefix: "REEL",
  kaneo_label_color: "#000",
  default_priority: "high",
  has_modality: true,
  modalities: {
    on_site: {
      label: "On-site",
      subtasks: [
        { id: "script", name: "Script", role: "creative", duration_days: 2 },
        {
          id: "recording",
          name: "Recording",
          role: "manager",
          duration_days: 1,
        },
      ],
    },
    distance: {
      label: "Distance",
      subtasks: [
        { id: "script", name: "Script", role: "creative", duration_days: 2 },
      ],
    },
  },
};

const webArticleActivity: ActivityType = {
  id: "web_article",
  name: "Web Article",
  icon: "📰",
  hash_prefix: "ART",
  kaneo_label_color: "#000",
  default_priority: "medium",
  has_modality: false,
  subtasks: [
    {
      id: "investigation",
      name: "Investigation",
      role: "creative",
      duration_days: 2,
    },
    { id: "drafting", name: "Drafting", role: "creative", duration_days: 3 },
  ],
};

const briefGeneralActivity: GeneralActivity = {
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
};

describe("getSubtaskList", () => {
  it("returns the modality's subtasks for an activity with has_modality true", () => {
    expect(getSubtaskList(reelModalityActivity, "on_site")).toHaveLength(2);
    expect(getSubtaskList(reelModalityActivity, "distance")).toHaveLength(1);
  });

  it("throws when an activity with modalities is queried without a modality", () => {
    expect(() => getSubtaskList(reelModalityActivity)).toThrow(/modality/);
  });

  it("throws when an unknown modality is provided", () => {
    expect(() => getSubtaskList(reelModalityActivity, "ghost")).toThrow(
      /no modality "ghost"/,
    );
  });

  it("returns the activity's top-level subtasks when has_modality is false", () => {
    expect(getSubtaskList(webArticleActivity)).toHaveLength(2);
    expect(getSubtaskList(webArticleActivity, "ignored")).toHaveLength(2);
  });

  it("returns an empty array for general activities", () => {
    expect(getSubtaskList(briefGeneralActivity)).toEqual([]);
  });
});
