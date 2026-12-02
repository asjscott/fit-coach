import { describe, expect, it } from "vitest";
import { goalCheckView } from "./goal-check";

// The Goal Check card at the top of Progress (spec #226 stories 22 and 37)
describe("the Goal Check card", () => {
  it("shows the verdict and the rate against the Target Rate, nearer zero end first", () => {
    expect(
      goalCheckView({
        state: "verdict",
        verdict: "on_track",
        wording: "On track",
        percentPerWeek: -0.7,
        targetRate: { min: -1, max: -0.5 },
      }),
    ).toEqual({ verdict: "On track", onTrack: true, detail: "−0.7% a week · aim −0.5 to −1.0%" });

    expect(
      goalCheckView({
        state: "verdict",
        verdict: "slower",
        wording: "Slower than planned",
        percentPerWeek: 0.05,
        targetRate: { min: 0.1, max: 0.5 },
      }),
    ).toEqual({ verdict: "Slower than planned", onTrack: false, detail: "+0.05% a week · aim +0.1 to +0.5%" });
  });

  // Story 58
  it("says how far away the Goal Weight is, when the server gives it", () => {
    expect(
      goalCheckView({
        state: "verdict",
        verdict: "on_track",
        wording: "On track",
        percentPerWeek: -0.7,
        targetRate: { min: -1, max: -0.5 },
        goalWeight: { kg: 74.8427411, weeks: 9, line: "About 9 weeks to 165 lb at this rate" },
      }),
    ).toEqual({
      verdict: "On track",
      onTrack: true,
      detail: "−0.7% a week · aim −0.5 to −1.0%",
      goalWeight: "About 9 weeks to 165 lb at this rate",
    });
  });

  it("shows a steady Target Rate as within plus or minus", () => {
    expect(
      goalCheckView({
        state: "verdict",
        verdict: "on_track",
        wording: "On track: weight steady",
        percentPerWeek: 0,
        targetRate: { min: -0.25, max: 0.25 },
      }).detail,
    ).toBe("0.0% a week · aim within ±0.25%");
  });

  it("says which week needs a Weigh-in in place of a verdict", () => {
    expect(
      goalCheckView({
        state: "missing_week",
        week: "2026-11-16",
        wording: "Weigh in every week to see if you're on track: none in the week of 16 Nov",
        targetRate: { min: -1, max: -0.5 },
      }),
    ).toEqual({
      verdict: null,
      onTrack: false,
      detail: "Weigh in every week to see if you're on track: none in the week of 16 Nov",
    });
  });
});
