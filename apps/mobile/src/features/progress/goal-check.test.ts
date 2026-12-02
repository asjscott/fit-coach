import { describe, expect, it } from "vitest";
import { goalCheckView } from "./goal-check";

// The Goal Check card at the top of Progress (spec #226 stories 22 and 37)
describe("the Goal Check card", () => {
  it("shows the verdict and the rate against the Target Rate, nearer zero end first", () => {
    expect(
      goalCheckView(
        {
          state: "verdict",
          verdict: "on_track",
          wording: "On track",
          percentPerWeek: -0.7,
          targetRate: { min: -1, max: -0.5 },
        },
        "kg",
      ),
    ).toEqual({ verdict: "On track", onTrack: true, detail: "−0.7% a week · aim −0.5 to −1.0%", signals: [] });

    expect(
      goalCheckView(
        {
          state: "verdict",
          verdict: "slower",
          wording: "Slower than planned",
          percentPerWeek: 0.05,
          targetRate: { min: 0.1, max: 0.5 },
        },
        "kg",
      ),
    ).toEqual({
      verdict: "Slower than planned",
      onTrack: false,
      detail: "+0.05% a week · aim +0.1 to +0.5%",
      signals: [],
    });
  });

  // Story 58
  it("says how far away the Goal Weight is, when the server gives it", () => {
    expect(
      goalCheckView(
        {
          state: "verdict",
          verdict: "on_track",
          wording: "On track",
          percentPerWeek: -0.7,
          targetRate: { min: -1, max: -0.5 },
          goalWeight: { kg: 74.8427411, weeks: 9, line: "About 9 weeks to 165 lb at this rate" },
        },
        "lb",
      ),
    ).toEqual({
      verdict: "On track",
      onTrack: true,
      detail: "−0.7% a week · aim −0.5 to −1.0%",
      signals: [],
      goalWeight: "About 9 weeks to 165 lb at this rate",
    });
  });

  it("shows a steady Target Rate as within plus or minus", () => {
    expect(
      goalCheckView(
        {
          state: "verdict",
          verdict: "on_track",
          wording: "On track: weight steady",
          percentPerWeek: 0,
          targetRate: { min: -0.25, max: 0.25 },
        },
        "kg",
      ).detail,
    ).toBe("0.0% a week · aim within ±0.25%");
  });

  it("says which week needs a Weigh-in in place of a verdict", () => {
    expect(
      goalCheckView(
        {
          state: "missing_week",
          week: "2026-11-16",
          wording: "Weigh in every week to see if you're on track: none in the week of 16 Nov",
          targetRate: { min: -1, max: -0.5 },
        },
        "kg",
      ),
    ).toEqual({
      verdict: null,
      onTrack: false,
      detail: "Weigh in every week to see if you're on track: none in the week of 16 Nov",
      signals: [],
    });
  });

  // Story 37: the wording leaves them out when weight is off the band, so the card lists them under it
  it("shows the Waist, Body Fat and strength signals that apply, the Waist in the user's unit", () => {
    expect(
      goalCheckView(
        {
          state: "verdict",
          verdict: "wrong_way",
          wording: "Going the wrong way: gaining 0.4% a week",
          percentPerWeek: 0.4,
          targetRate: { min: -0.25, max: 0.25 },
          waist: { direction: "down", change: -2.54 },
          bodyFat: { direction: "steady", change: 0.4 },
          strength: { up: 7, down: 1, compared: 9 },
        },
        "lb",
      ).signals,
    ).toEqual(["Waist down 1 in", "Body Fat steady", "7 of 9 Exercises up, 1 down"]);
  });

  const recomp = { state: "verdict", percentPerWeek: 0.05, targetRate: { min: -0.25, max: 0.25 } } as const;

  it("leaves out the signals the wording already names", () => {
    expect(
      goalCheckView(
        {
          ...recomp,
          verdict: "on_track",
          wording: "On track: weight steady, Waist down 1.6 cm, Body Fat down 1.2%",
          waist: { direction: "down", change: -1.6 },
          bodyFat: { direction: "down", change: -1.2 },
        },
        "kg",
      ).signals,
    ).toEqual([]);
    expect(
      goalCheckView(
        {
          ...recomp,
          verdict: "wrong_way",
          wording: "Going the wrong way: weight steady, but Waist up 2.9 cm and Body Fat up 1.2%",
          waist: { direction: "up", change: 2.9 },
          bodyFat: { direction: "up", change: 1.2 },
        },
        "kg",
      ).signals,
    ).toEqual([]);
  });

  // "Waist and strength not moving yet" names the steady Waist, but not how many Exercises went up
  it("lists those it doesn't name, and a steady measure it names as not moving yet is named", () => {
    expect(
      goalCheckView(
        {
          ...recomp,
          verdict: "on_track",
          wording: "On track: weight steady, Waist down 1.6 cm",
          waist: { direction: "down", change: -1.6 },
          bodyFat: { direction: "steady", change: 0.2 },
        },
        "kg",
      ).signals,
    ).toEqual(["Body Fat steady"]);
    expect(
      goalCheckView(
        {
          ...recomp,
          verdict: "on_track",
          wording: "On track: weight steady, Waist and strength not moving yet",
          waist: { direction: "steady", change: 0.2 },
          strength: { up: 3, down: 3, compared: 9 },
        },
        "kg",
      ).signals,
    ).toEqual(["3 of 9 Exercises up, 3 down"]);
  });
});
