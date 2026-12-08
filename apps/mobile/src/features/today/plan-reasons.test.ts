import type { Muscle, PlanReason } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { planReasonLines, progressionChangeLine } from "./plan-reasons";

// Wednesday 4 November 2026, in the phone's own time
const wednesday = new Date(2026, 10, 4, 12);
const lines = (reasons: PlanReason[] | undefined) => planReasonLines(reasons, wednesday);

const recovering = (muscles: Muscle[], lastSetOn = "2026-11-02"): PlanReason => ({
  code: "recovering",
  muscles,
  lastSetOn,
});
const behind = (muscles: Muscle[]): PlanReason => ({ code: "behind", muscles });

// Story 42, #132: why an Exercise's Working Level changed, under the Exercise
describe("progressionChangeLine", () => {
  it.each([
    [{ code: "target-up" }, "More reps: every Set reached the target."],
    // Story 54, #135
    [{ code: "seconds-up" }, "More seconds: every Set reached the target."],
    [{ code: "load-up" }, "Heavier: every Set reached the top of the range."],
    [{ code: "new-base" }, "From the weight you lifted last time."],
    // Stories 47–49, #134
    [{ code: "load-down" }, "Lighter: the last two times fell short of the target."],
    [{ code: "target-down" }, "Fewer: the last two times fell short of the target."],
    // Stories 35, 55: at 20 reps, 15 reps or 60 seconds
    [{ code: "held-at-top" }, "Held at the top: no heavier weight or harder variant here."],
    // Story 44
    [{ code: "rpe-10" }, "Held: your last Set was RPE 10, all you had."],
  ] as const)("words %o", (change, line) => {
    expect(progressionChangeLine(change, "goblet-squat")).toBe(line);
  });

  // Story 55: named by the harder variant now planned, as the user reads it in a sentence
  it.each([
    ["decline-push-up", "Ready for decline push-ups."],
    ["barbell-bench-press", "Ready for barbell bench presses."],
    ["bulgarian-split-squat", "Ready for Bulgarian split squats."],
    ["front-rack-carry", "Ready for front-rack carries."],
  ])("words the harder variant %s by its name", (slug, line) => {
    expect(progressionChangeLine({ code: "harder-variant", from: "push-up" }, slug)).toBe(line);
  });

  it("says nothing when nothing changed", () => {
    expect(progressionChangeLine(undefined, "goblet-squat")).toBeNull();
  });
});

describe("planReasonLines", () => {
  it("says which group is recovering, and from which day", () => {
    expect(lines([recovering(["quads", "hamstrings", "glutes"])])).toEqual(["Legs are recovering from Monday."]);
  });

  // FA1: a run holds back only quads, so RDLs, glute bridges and calf raises stay in
  it.each([
    [["quads"], "Quads are"],
    [["quads", "glutes"], "Quads and Glutes are"],
    [["upper_back"], "Upper Back is"],
    [["chest", "lats"], "Lats and Chest are"],
    [["quads", "lats", "upper_back"], "Quads and Back are"],
  ] as const)("names %j by the Muscles when only part of a group is recovering: %s", (muscles, words) => {
    expect(lines([recovering([...muscles])])[0]).toBe(`${words} recovering from Monday.`);
  });

  // FA1: the day after a run
  it("says yesterday when the last Set or Activity was the day before", () => {
    expect(lines([recovering(["chest"], "2026-11-03")])).toEqual(["Chest is recovering from yesterday."]);
  });

  it("says today when the last Set was today", () => {
    expect(lines([recovering(["chest"], "2026-11-04")])).toEqual(["Chest is recovering from today."]);
  });

  // The Day Summary's "Tomorrow:" line: yesterday would read as today to tomorrow, so it goes by its weekday
  it("names yesterday by its weekday when read for tomorrow", () => {
    const forTomorrow = (lastSetOn: string) =>
      planReasonLines([recovering(["chest"], lastSetOn)], wednesday, "tomorrow");
    expect(forTomorrow("2026-11-03")).toEqual(["Chest is recovering from Tuesday."]);
    expect(forTomorrow("2026-11-04")).toEqual(["Chest is recovering from today."]);
  });

  it("says when the week's work is done", () => {
    expect(lines([{ code: "budget-met" }])).toEqual(["This week's work is done. This one's extra."]);
  });

  it("names the group furthest behind", () => {
    expect(lines([behind(["lats", "upper_back"])])).toEqual(["Back is furthest behind this week."]);
  });

  it.each([
    [["quads", "hamstrings", "glutes"], "Legs are"],
    [["lats", "upper_back"], "Back is"],
    [["chest"], "Chest is"],
    [["side_delts"], "Shoulders are"],
    [["abs"], "Core is"],
  ] as const)("names %j as a group: %s", (muscles, words) => {
    expect(lines([behind([...muscles])])[0]).toBe(`${words} furthest behind this week.`);
  });

  it("names each group once, in the order of the groups", () => {
    expect(lines([recovering(["abs", "upper_back", "lats", "quads"])])).toEqual([
      "Quads, Back and Core are recovering from Monday.",
    ]);
  });

  it("leaves out Muscles in no group", () => {
    expect(lines([recovering(["triceps", "chest"])])).toEqual(["Chest is recovering from Monday."]);
    expect(lines([recovering(["triceps"])])).toEqual([]);
  });

  it("puts recovering first, then budget met, then behind, whatever order they're stored in", () => {
    expect(lines([behind(["abs"]), { code: "budget-met" }, recovering(["quads"])])).toEqual([
      "Quads are recovering from Monday.",
      "This week's work is done. This one's extra.",
      "Core is furthest behind this week.",
    ]);
  });

  it("gives nothing for a plan stored without reasons", () => {
    expect(lines(undefined)).toEqual([]);
    expect(lines([])).toEqual([]);
  });
});
