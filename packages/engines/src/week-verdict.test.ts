import { describe, expect, it } from "vitest";
import { loadJumpLine, weekVerdict, type WeekVerdictInput } from "./week-verdict";

// A full week of 3 Workouts with nothing else known
const week = (input: Partial<WeekVerdictInput> = {}): WeekVerdictInput => ({
  workouts: { done: 3, planned: 3 },
  partWeek: false,
  prs: 0,
  deload: false,
  unit: "kg",
  ...input,
});

describe("weekVerdict", () => {
  it("calls a week with every Workout done a full week", () => {
    expect(weekVerdict(week())).toEqual({ sentence: "A full week.", line: "Every Workout done." });
  });

  it("names the PRs of a full week", () => {
    expect(weekVerdict(week({ prs: 2, kcal: "in", protein: "in", weighInChangeKg: -0.4 }))).toEqual({
      sentence: "A full week, and two PRs.",
      line: "Every Workout done, food in range on average, and 0.4 kg down.",
    });
    expect(weekVerdict(week({ prs: 1 })).sentence).toBe("A full week, and a PR.");
  });

  it("calls a week short of its Workouts a short week, saying how short", () => {
    expect(weekVerdict(week({ workouts: { done: 1, planned: 3 }, kcal: "below" }))).toEqual({
      sentence: "A short week.",
      line: "1 of 3 Workouts done, and calories under on average.",
    });
  });

  it("still names the PRs of a short week", () => {
    expect(weekVerdict(week({ workouts: { done: 2, planned: 4 }, prs: 3 })).sentence).toBe(
      "A short week, but three PRs.",
    );
  });

  it("says plainly when nothing at all was logged", () => {
    expect(weekVerdict(week({ workouts: { done: 0, planned: 3 } }))).toEqual({
      sentence: "A quiet week.",
      line: "No Workouts or food logged. A new week starts Monday.",
    });
  });

  it("says a week with food but no Workouts had none", () => {
    expect(weekVerdict(week({ workouts: { done: 0, planned: 3 }, kcal: "over", protein: "in" }))).toEqual({
      sentence: "No Workouts this week.",
      line: "0 of 3 Workouts done, and calories over on average.",
    });
  });

  it("puts a deload week first, as lighter on purpose", () => {
    expect(weekVerdict(week({ deload: true, prs: 1, workouts: { done: 2, planned: 3 } }))).toEqual({
      sentence: "A deload week, lighter on purpose.",
      line: "2 of 3 Workouts done.",
    });
  });

  it("calls a short part first week a first week to build on", () => {
    expect(weekVerdict(week({ partWeek: true, workouts: { done: 1, planned: 2 } })).sentence).toBe(
      "A first week to build on.",
    );
  });

  it("says when protein fell short of food otherwise in range", () => {
    expect(weekVerdict(week({ kcal: "in", protein: "below" })).line).toBe(
      "Every Workout done, and calories in range but protein short.",
    );
  });

  it("gives the weight change in the user's unit, and calls a tiny one steady", () => {
    expect(weekVerdict(week({ weighInChangeKg: 0.9, unit: "lb" })).line).toBe("Every Workout done, and 2 lb up.");
    expect(weekVerdict(week({ weighInChangeKg: 0.02 })).line).toBe("Every Workout done, and weight steady.");
  });

  // Spec #226 story 39: the Goal Check's verdict, when the week has one
  it("says the Goal Check's verdict and rate when the week has one", () => {
    expect(weekVerdict(week({ goalCheck: { verdict: "on_track", percentPerWeek: -0.7 } })).sentence).toBe(
      "A full week, and on track: 0.7% down a week.",
    );
    expect(
      weekVerdict(week({ workouts: { done: 1, planned: 3 }, goalCheck: { verdict: "slower", percentPerWeek: 0.05 } }))
        .sentence,
    ).toBe("A short week, and slower than planned: 0.05% up a week.");
    expect(weekVerdict(week({ goalCheck: { verdict: "wrong_way", percentPerWeek: 0 } })).sentence).toBe(
      "A full week, and going the wrong way: weight steady.",
    );
  });

  it("lists the verdict after a week's PRs, keeping a short week's but", () => {
    expect(weekVerdict(week({ prs: 2, goalCheck: { verdict: "faster", percentPerWeek: 0.62 } })).sentence).toBe(
      "A full week, two PRs, and faster than planned: 0.62% up a week.",
    );
    expect(
      weekVerdict(
        week({ workouts: { done: 2, planned: 4 }, prs: 1, goalCheck: { verdict: "on_track", percentPerWeek: 0.3 } }),
      ).sentence,
    ).toBe("A short week, but a PR, and on track: 0.3% up a week.");
  });

  it("keeps the sentence as it was without a verdict", () => {
    expect(weekVerdict(week({ prs: 2 })).sentence).toBe("A full week, and two PRs.");
    expect(weekVerdict(week({ deload: true })).sentence).toBe("A deload week, lighter on purpose.");
  });
});

// TJ1: the Week Summary shows the line as it is, so it ends its sentence
describe("loadJumpLine", () => {
  it("says how big the jump was, ending with a full stop", () => {
    expect(loadJumpLine({ percent: 160 })).toBe(
      "This week's Training Load was 160% of your average over the 4 weeks before. A jump that big is worth easing into: see how you recover before adding more.",
    );
  });

  it("says when the week came after 4 weeks with none", () => {
    expect(loadJumpLine({ percent: null })).toBe(
      "This week's training came after 4 weeks with none. A jump that big is worth easing into: see how you recover before adding more.",
    );
  });
});
