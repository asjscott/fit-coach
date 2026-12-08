import { describe, expect, it } from "vitest";
import { finishedToday, hardActivityOn, restDay } from "./rest-day";
import { withPending } from "./training-summaries";

// Worked weeks run Monday 19 to Sunday 25 October 2026; these tests run on Los Angeles time (UTC-7 that week)
const finished = (endedAt: string) => ({
  startedAt: new Date(Date.parse(endedAt) - 60 * 60_000).toISOString(),
  endedAt,
  workoutExercises: [],
});

// A walk, the Recovery Workout's first Exercise
const recovery = (endedAt: string) => ({
  ...finished(endedAt),
  workoutExercises: [{ slug: "walk", sets: [{ kind: "timed" as const, seconds: 1200, loggedAt: endedAt }] }],
});

describe("restDay", () => {
  it("doesn't count a Recovery Workout as training, today, yesterday or towards days per week", () => {
    const thursday = new Date("2026-10-22T18:00:00-07:00");
    const week = [finished("2026-10-19T08:00:00-07:00"), recovery("2026-10-21T08:00:00-07:00")];
    expect(restDay([...week, recovery("2026-10-22T08:00:00-07:00")], thursday, 2)).toBeNull();
  });

  it("recommends one when a Workout was finished today", () => {
    const wednesday = new Date("2026-10-21T18:00:00-07:00");
    expect(restDay([finished("2026-10-21T08:00:00-07:00")], wednesday, 4)).toBe("trained-today");
  });

  it("goes by the local day, not the UTC one", () => {
    const wednesdayMorning = new Date("2026-10-21T08:00:00-07:00");
    // Late on Tuesday locally, already Wednesday in UTC
    const lateTuesday = finished("2026-10-20T22:30:00-07:00");
    expect(restDay([lateTuesday], wednesdayMorning, 6)).not.toBe("trained-today");
  });

  it("recommends none on a day with nothing to recover from", () => {
    const wednesday = new Date("2026-10-21T18:00:00-07:00");
    expect(restDay([finished("2026-10-19T08:00:00-07:00")], wednesday, 4)).toBeNull();
  });

  it("recommends one the day after a Workout when the rest of the week still fits after today", () => {
    // Monday and Wednesday done, so 2 of 4 left, and Friday to Sunday are free
    const thursday = new Date("2026-10-22T18:00:00-07:00");
    const week = [finished("2026-10-19T08:00:00-07:00"), finished("2026-10-21T08:00:00-07:00")];
    expect(restDay(week, thursday, 4)).toBe("trained-yesterday");
  });

  it("recommends one the day after a Workout when the rest of the week fits exactly", () => {
    // Monday and Thursday done, so 2 of 4 left, and only Saturday and Sunday are free
    const friday = new Date("2026-10-23T18:00:00-07:00");
    const week = [finished("2026-10-19T08:00:00-07:00"), finished("2026-10-22T08:00:00-07:00")];
    expect(restDay(week, friday, 4)).toBe("trained-yesterday");
  });

  it("recommends none the day after a Workout when resting would leave too few days", () => {
    // Monday and Friday done, so 2 of 4 left, and only Sunday follows Saturday
    const saturday = new Date("2026-10-24T18:00:00-07:00");
    const week = [finished("2026-10-19T08:00:00-07:00"), finished("2026-10-23T08:00:00-07:00")];
    expect(restDay(week, saturday, 4)).toBeNull();
  });

  it("recommends one on Monday after a Sunday Workout: the new week has all its days", () => {
    const monday = new Date("2026-10-26T18:00:00-07:00");
    expect(restDay([finished("2026-10-25T08:00:00-07:00")], monday, 6)).toBe("trained-yesterday");
  });

  it("recommends one once days per week is reached, even days after the last Workout", () => {
    // Monday, Tuesday and Wednesday done, 3 of 3, and nothing finished since
    const friday = new Date("2026-10-23T18:00:00-07:00");
    const week = [
      finished("2026-10-19T08:00:00-07:00"),
      finished("2026-10-20T08:00:00-07:00"),
      finished("2026-10-21T08:00:00-07:00"),
    ];
    expect(restDay(week, friday, 3)).toBe("days-per-week-reached");
  });

  it("says the week is done rather than today is, on the Workout that reaches days per week", () => {
    const tuesday = new Date("2026-10-20T18:00:00-07:00");
    const week = [finished("2026-10-19T08:00:00-07:00"), finished("2026-10-20T08:00:00-07:00")];
    expect(restDay(week, tuesday, 2)).toBe("days-per-week-reached");
  });

  it("counts last week's Workouts towards nothing", () => {
    const wednesday = new Date("2026-10-28T18:00:00-07:00");
    const lastWeek = [
      finished("2026-10-19T08:00:00-07:00"),
      finished("2026-10-20T08:00:00-07:00"),
      finished("2026-10-21T08:00:00-07:00"),
    ];
    expect(restDay(lastWeek, wednesday, 3)).toBeNull();
  });

  it("counts Pending Workouts, whichever list they arrive in", () => {
    const friday = new Date("2026-10-23T18:00:00-07:00");
    const history = [
      { ...finished("2026-10-19T08:00:00-07:00"), id: "uploaded-monday" },
      { ...finished("2026-10-21T08:00:00-07:00"), id: "uploaded-wednesday" },
    ];
    const pending = [{ ...finished("2026-10-22T08:00:00-07:00"), id: "pending-thursday" }];
    expect(restDay(withPending(pending, history), friday, 3)).toBe("days-per-week-reached");
  });

  it("counts a Pending Workout offline, when it's the only one known", () => {
    // Thursday's Pending Workout, so 2 of 3 left, and Saturday and Sunday are free
    const friday = new Date("2026-10-23T18:00:00-07:00");
    const pending = [{ ...finished("2026-10-22T08:00:00-07:00"), id: "pending-thursday" }];
    expect(restDay(withPending(pending, null), friday, 3)).toBe("trained-yesterday");
  });

  it("needs days per week to say whether the rest of the week fits", () => {
    const thursday = new Date("2026-10-22T18:00:00-07:00");
    expect(restDay([finished("2026-10-21T08:00:00-07:00")], thursday, undefined)).toBeNull();
  });
});

// An Activity ending at the given time, on that time's date unless another is given
const activity = (
  endedAt: string,
  minutes: number,
  effort: "easy" | "moderate" | "hard",
  id = endedAt,
  date = endedAt.slice(0, 10),
) => ({ id, minutes, effort, endedAt, date });

describe("restDay after an Activity", () => {
  // Monday's Workout done, so 2 of 3 left, and Friday to Sunday are free after Thursday
  const thursday = new Date("2026-10-22T18:00:00-07:00");
  const monday = [finished("2026-10-19T08:00:00-07:00")];

  it("recommends one the day after a Hard Activity of 30 minutes, when the week's other Workouts still fit", () => {
    const run = activity("2026-10-21T18:00:00-07:00", 30, "hard");
    expect(restDay(monday, thursday, 3, [run])).toBe("hard-activity-yesterday");
  });

  it("recommends one the day after an Activity of 90 minutes at any Effort", () => {
    const ride = activity("2026-10-21T18:00:00-07:00", 90, "easy");
    expect(restDay(monday, thursday, 3, [ride])).toBe("hard-activity-yesterday");
  });

  it("recommends none after an Activity that isn't hard: Hard for 25 minutes, or Moderate for 80", () => {
    const short = activity("2026-10-21T18:00:00-07:00", 25, "hard");
    const moderate = activity("2026-10-21T19:00:00-07:00", 80, "moderate");
    expect(restDay(monday, thursday, 3, [short, moderate])).toBeNull();
  });

  it("recommends none after a hard Activity when resting would leave too few days for the week's Workouts", () => {
    // Nothing done yet, so 4 of 4 left, and only Friday to Sunday follow Thursday
    const run = activity("2026-10-21T18:00:00-07:00", 45, "hard");
    expect(restDay([], thursday, 4, [run])).toBeNull();
  });

  it("goes by yesterday on the phone's local day, not two days ago", () => {
    const tuesday = activity("2026-10-20T18:00:00-07:00", 45, "hard");
    expect(restDay(monday, thursday, 3, [tuesday])).toBeNull();
  });

  it("never counts an Activity today as trained today", () => {
    const run = activity("2026-10-22T07:00:00-07:00", 60, "hard");
    expect(restDay(monday, thursday, 3, [run])).toBeNull();
  });

  it("never counts an Activity yesterday as trained yesterday", () => {
    const easy = activity("2026-10-21T07:00:00-07:00", 30, "easy");
    expect(restDay(monday, thursday, 3, [easy])).toBeNull();
  });

  it("never counts Activities towards days per week", () => {
    // Monday's Workout and four Activities this week, against 2 days per week
    const week = ["19", "20", "21", "22"].map((day) => activity(`2026-10-${day}T07:00:00-07:00`, 20, "easy"));
    expect(restDay(monday, thursday, 2, week)).toBeNull();
  });

  it("says trained yesterday, not the Activity, when there was a Workout yesterday too", () => {
    const wednesday = [...monday, finished("2026-10-21T08:00:00-07:00")];
    const run = activity("2026-10-21T18:00:00-07:00", 45, "hard");
    expect(restDay(wednesday, thursday, 4, [run])).toBe("trained-yesterday");
  });

  it("counts a Pending Activity offline, when it's the only one known", () => {
    const pending = [activity("2026-10-21T18:00:00-07:00", 45, "hard", "pending-run")];
    expect(restDay(monday, thursday, 3, withPending(pending, null))).toBe("hard-activity-yesterday");
  });
});

describe("hardActivityOn", () => {
  // RA4: the Day Summary's receipt picks a day's Activities by their date, so the Rest Day line does too
  it("goes by the Activity's date, not the day it ended on the phone's clock", () => {
    const wednesday = new Date("2026-10-21T12:00:00-07:00");
    const pastMidnight = activity("2026-10-22T00:30:00-07:00", 120, "moderate", "ride", "2026-10-21");
    const travelled = activity("2026-10-21T23:00:00-07:00", 60, "hard", "run", "2026-10-22");
    expect(hardActivityOn([pastMidnight], wednesday)).toBe(pastMidnight);
    expect(hardActivityOn([travelled], wednesday)).toBeUndefined();
  });

  it("finds the day's hard Activity, the longest when there are several", () => {
    const wednesday = new Date("2026-10-21T12:00:00-07:00");
    const easy = activity("2026-10-21T07:00:00-07:00", 30, "easy");
    const run = activity("2026-10-21T08:00:00-07:00", 45, "hard");
    const ride = activity("2026-10-21T18:00:00-07:00", 120, "moderate");
    expect(hardActivityOn([easy, run, ride], wednesday)).toBe(ride);
    expect(hardActivityOn([easy], wednesday)).toBeUndefined();
  });
});

describe("finishedToday", () => {
  it("leaves out a Recovery Workout, so the Planned Workout is offered again", () => {
    const wednesday = new Date("2026-10-21T18:00:00-07:00");
    expect(finishedToday([recovery("2026-10-21T08:00:00-07:00")], wednesday)).toEqual([]);
  });

  it("keeps the Workouts finished on the phone's local day", () => {
    const wednesday = new Date("2026-10-21T18:00:00-07:00");
    const today = finished("2026-10-21T08:00:00-07:00");
    expect(finishedToday([today, finished("2026-10-20T22:30:00-07:00")], wednesday)).toEqual([today]);
  });
});
