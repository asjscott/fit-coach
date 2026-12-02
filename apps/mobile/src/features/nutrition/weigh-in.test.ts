import { describe, expect, it } from "vitest";
import { showsWeighInReminder, weighInAnswers, weighInDays } from "./weigh-in";

// Monday 16 November 2026, mid-morning in Toronto
const monday = new Date("2026-11-16T15:00:00Z");
const timeZone = "America/Toronto";

describe("showsWeighInReminder", () => {
  // Spec #158 story 12: Today asks on the Weigh-in Day, Monday unless the user changes it
  it("shows on a Monday for a user who never chose a Weigh-in Day", () => {
    const latestWeighIn = { date: "2026-11-09", kg: 80 };
    expect(showsWeighInReminder({ weighInDay: undefined, latestWeighIn, now: monday, timeZone })).toBe(true);
  });

  it("shows on the chosen Weigh-in Day only", () => {
    const latestWeighIn = { date: "2026-11-11", kg: 80 };
    const thursday = new Date("2026-11-19T15:00:00Z");
    expect(showsWeighInReminder({ weighInDay: "thursday", latestWeighIn, now: thursday, timeZone })).toBe(true);
    expect(showsWeighInReminder({ weighInDay: "thursday", latestWeighIn, now: monday, timeZone })).toBe(false);
  });

  // Spec #158 story 13: it goes once this week has a Weigh-in, whichever day it was logged for
  it("doesn't show once this week's Weigh-in is logged", () => {
    expect(
      showsWeighInReminder({
        weighInDay: "monday",
        latestWeighIn: { date: "2026-11-16", kg: 80 },
        now: monday,
        timeZone,
      }),
    ).toBe(false);
    const sunday = new Date("2026-11-22T15:00:00Z");
    expect(
      showsWeighInReminder({
        weighInDay: "sunday",
        latestWeighIn: { date: "2026-11-16", kg: 80 },
        now: sunday,
        timeZone,
      }),
    ).toBe(false);
  });

  // The phone's copy of the user can be from last week, so last week's Weigh-in doesn't count for this one
  it("shows when the latest Weigh-in is last week's", () => {
    expect(
      showsWeighInReminder({
        weighInDay: "monday",
        latestWeighIn: { date: "2026-11-15", kg: 80 },
        now: monday,
        timeZone,
      }),
    ).toBe(true);
  });

  it("goes by the day in the user's timezone", () => {
    // Still Sunday evening in Toronto
    const sundayInToronto = new Date("2026-11-16T03:00:00Z");
    const latestWeighIn = { date: "2026-11-09", kg: 80 };
    expect(showsWeighInReminder({ weighInDay: "monday", latestWeighIn, now: sundayInToronto, timeZone })).toBe(false);
  });
});

describe("weighInDays", () => {
  // Spec #158 story 17: today or any of the 6 days before it
  it("offers today and the 6 days before it, newest first", () => {
    expect(weighInDays(monday, timeZone)).toEqual([
      { date: "2026-11-16", label: "Today" },
      { date: "2026-11-15", label: "Yesterday" },
      { date: "2026-11-14", label: "Saturday" },
      { date: "2026-11-13", label: "Friday" },
      { date: "2026-11-12", label: "Thursday" },
      { date: "2026-11-11", label: "Wednesday" },
      { date: "2026-11-10", label: "Tuesday" },
    ]);
  });
});

// Spec #158 story 15, #226 stories 5 to 8: the weight, and optionally the Waist and Body Fat %, as typed
describe("weighInAnswers", () => {
  it("takes a weight alone, as before", () => {
    expect(weighInAnswers({ weight: "176.4", waist: "", bodyFat: " " }, "lb")).toEqual({
      upload: { weight: 176.4, unit: "lb" },
    });
  });

  it("takes a Waist in the unit that goes with the weight's, and a Body Fat %", () => {
    expect(weighInAnswers({ weight: "80", waist: "86,5", bodyFat: "18.4" }, "kg")).toEqual({
      upload: { weight: 80, unit: "kg", waist: 86.5, bodyFatPercent: 18.4 },
    });
    expect(weighInAnswers({ weight: "180", waist: "34", bodyFat: "" }, "lb")).toEqual({
      upload: { weight: 180, unit: "lb", waist: 34 },
    });
  });

  it("says what's wrong with each answer out of range", () => {
    expect(weighInAnswers({ weight: "", waist: "15", bodyFat: "61" }, "lb")).toEqual({
      errors: { weight: "Enter your weight", waist: "Must be 16 in or more", bodyFat: "Must be 60% or less" },
    });
    expect(weighInAnswers({ weight: "80", waist: "201", bodyFat: "18.25" }, "kg")).toEqual({
      errors: { waist: "Must be 200 cm or less", bodyFat: "To one decimal, such as 18.5" },
    });
  });

  it("refuses something that isn't a number", () => {
    expect(weighInAnswers({ weight: "80", waist: "abc", bodyFat: "" }, "kg")).toEqual({
      errors: { waist: "Enter your waist" },
    });
  });
});
