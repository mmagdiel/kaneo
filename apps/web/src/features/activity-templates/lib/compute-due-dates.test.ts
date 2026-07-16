import { describe, expect, it } from "vitest";
import {
  computeSubtaskDueDates,
  startOfDay,
  subtractBusinessDays,
} from "./compute-due-dates";
import type { Subtask } from "./schema";

const mkSub = (id: string, duration_days: number): Subtask => ({
  id,
  name: id,
  role: "creative",
  duration_days,
});

describe("startOfDay", () => {
  it("zeroes the time portion", () => {
    const d = new Date("2026-07-14T15:42:33.123Z");
    const local = startOfDay(d);
    expect(local.getHours()).toBe(0);
    expect(local.getMinutes()).toBe(0);
    expect(local.getSeconds()).toBe(0);
    expect(local.getMilliseconds()).toBe(0);
  });
});

describe("subtractBusinessDays", () => {
  it("subtracts 1 business day from a Wednesday", () => {
    const wed = new Date(2026, 6, 8); // Wed Jul 8 2026
    const tue = subtractBusinessDays(wed, 1);
    expect(tue.getDay()).toBe(2); // Tue
    expect(tue.getDate()).toBe(7);
  });

  it("skips the weekend when walking back from a Friday", () => {
    const fri = new Date(2026, 6, 10); // Fri Jul 10 2026
    const next = subtractBusinessDays(fri, 1);
    // Friday minus 1 business day = Thursday Jul 9 (the immediately previous
    // business day; Saturday and Sunday are not in the way here).
    expect(next.getDay()).toBe(4); // Thu
    expect(next.getDate()).toBe(9);
  });

  it("does not mutate the input", () => {
    const fri = new Date(2026, 6, 10);
    const before = fri.getTime();
    subtractBusinessDays(fri, 3);
    expect(fri.getTime()).toBe(before);
  });
});

describe("computeSubtaskDueDates", () => {
  it("walks a clean chain without clamping when dates stay in the future", () => {
    // Each subtask is 1 BD so the walk from publication Wed Jul 15
    // (getDay=3) lands each predecessor exactly one business day earlier.
    const subtasks = [
      mkSub("script", 1),
      mkSub("recording", 1),
      mkSub("edition", 1),
      mkSub("publication", 1),
    ];
    const now = new Date(2026, 6, 6); // Mon Jul 6 2026
    const publication = new Date(2026, 6, 15); // Wed Jul 15
    const result = computeSubtaskDueDates(subtasks, publication, now);

    expect(result.clampedSubtaskIds).toEqual([]);
    expect(result.dueDates).toHaveLength(4);
    // Publication lands on the entered date.
    expect(result.dueDates[3].getDate()).toBe(15); // Wed
    expect(result.dueDates[3].getDay()).toBe(3);
    // edition = publication - 1 BD = Tue Jul 14.
    expect(result.dueDates[2].getDay()).toBe(2);
    expect(result.dueDates[2].getDate()).toBe(14);
    // recording = edition - 1 BD = Mon Jul 13.
    expect(result.dueDates[1].getDay()).toBe(1);
    expect(result.dueDates[1].getDate()).toBe(13);
    // script = recording - 1 BD = Fri Jul 10 (back through Sun / Sat are
    // skipped).
    expect(result.dueDates[0].getDay()).toBe(5); // Fri
    expect(result.dueDates[0].getDate()).toBe(10);
  });

  it("clamps subtasks whose computed dates would land in the past", () => {
    const subtasks = Array.from({ length: 6 }, (_, i) => mkSub(`s${i}`, 1));
    const now = new Date(2026, 6, 6); // Mon Jul 6 2026
    const publication = new Date(2026, 6, 8); // Wed Jul 8 — only 2 business days away
    const result = computeSubtaskDueDates(subtasks, publication, now);

    expect(result.dueDates).toHaveLength(6);
    // The early subtasks should be clamped to today.
    const today = startOfDay(now).getTime();
    for (const d of result.dueDates) {
      expect(d.getTime()).toBeGreaterThanOrEqual(today);
    }
    expect(result.clampedSubtaskIds.length).toBeGreaterThan(0);
  });

  it("returns empty arrays for an empty subtask list", () => {
    const result = computeSubtaskDueDates([], new Date(), new Date());
    expect(result).toEqual({ dueDates: [], clampedSubtaskIds: [] });
  });

  it("clamps every subtask when publicationDate is in the past", () => {
    const subtasks = [mkSub("s1", 1), mkSub("s2", 1), mkSub("s3", 1)];
    const now = new Date(2026, 6, 14);
    const yesterday = new Date(2026, 6, 13);
    const result = computeSubtaskDueDates(subtasks, yesterday, now);
    expect(result.dueDates).toHaveLength(3);
    expect(result.clampedSubtaskIds.length).toBe(3);
  });

  it("Saturday and Sunday do not contribute to the walk", () => {
    // 2 business days back from a Monday should land on the prior Thursday,
    // not skip-counting Sat/Sun as days (Sun 12 / Sat 11 are skipped).
    const mon = new Date(2026, 6, 13);
    const result = subtractBusinessDays(mon, 2);
    expect(result.getDay()).toBe(4); // Thu
    expect(result.getDate()).toBe(9);
  });
});
