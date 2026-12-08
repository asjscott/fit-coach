import { describe, expect, it } from "vitest";
import { daysFrom } from "./local-dates";
import { loadJump, trainingLoadDays } from "./training-load";

// Weeks of 2026: Monday 2 November is the week judged; the 4 before it start on 5, 12, 19 and 26 October
const WEEK = "2026-11-02";
const WEEKS_BEFORE = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"];

// Each week's Training Load, all of it on its Monday
const loadsOn = (weeks: Record<string, number>) => new Map(Object.entries(weeks));
const steadyWeeksBefore = (load: number) => Object.fromEntries(WEEKS_BEFORE.map((monday) => [monday, load]));

// Spec #246 story 49, #253: the week's Training Load against the average of the 4 weeks before it (ADR 0012)
describe("loadJump", () => {
  it("is a jump when the week's load is over 130% of the average of the 4 weeks before", () => {
    // The 4 weeks average 1000: 1500 is 150%
    const loads = loadsOn({ ...steadyWeeksBefore(1000), [WEEK]: 1000, "2026-11-04": 500 });

    expect(loadJump(loads, WEEK)).toEqual({ percent: 150 });
  });

  it("averages the 4 weeks before over all 4, the ones with less load too", () => {
    // 600, 1000, 1400 and 0 average 750: 1200 is 160%
    const loads = loadsOn({ "2026-10-05": 600, "2026-10-13": 1000, "2026-10-25": 1400, [WEEK]: 1200 });

    expect(loadJump(loads, WEEK)).toEqual({ percent: 160 });
  });

  it("is no jump at 130% or under", () => {
    expect(loadJump(loadsOn({ ...steadyWeeksBefore(1000), [WEEK]: 1300 }), WEEK)).toBeNull();
    expect(loadJump(loadsOn({ ...steadyWeeksBefore(1000), [WEEK]: 400 }), WEEK)).toBeNull();
  });

  it("counts only the week's own days, not the week after's", () => {
    expect(loadJump(loadsOn({ ...steadyWeeksBefore(1000), [WEEK]: 1000, "2026-11-09": 2000 }), WEEK)).toBeNull();
  });

  // Story 48: a cold start never reads as a jump
  it("waits for 4 weeks of history before the week", () => {
    // The first load a day into the first of the 4 weeks: under 4 weeks before the week
    const short = loadsOn({ "2026-10-06": 1000, "2026-10-12": 1000, "2026-10-19": 1000, [WEEK]: 3000 });
    expect(loadJump(short, WEEK)).toBeNull();
    expect(loadJump(loadsOn({ [WEEK]: 3000 }), WEEK)).toBeNull();
    expect(loadJump(new Map(), WEEK)).toBeNull();
  });

  // A first week back after 4 without training asks much more than the user is used to
  it("is a jump after 4 weeks with no load, once there's history before them", () => {
    const loads = loadsOn({ "2026-09-28": 1000, [WEEK]: 300 });

    expect(loadJump(loads, WEEK)).toEqual({ percent: null });
  });

  it("is no jump in a week with no load", () => {
    expect(loadJump(loadsOn({ "2026-09-28": 1000 }), WEEK)).toBeNull();
  });
});

// TL4: Fitness and Recent Load each start as the average of the days so far, not from zero, so a steady user's Form
// sits near zero from the start instead of reading as overreaching while Fitness catches up
describe("trainingLoadDays", () => {
  // 6 weeks of 3 Workouts a week, Monday, Wednesday and Friday, each a Training Load of 300
  const steady = new Map<string, number>();
  for (let week = 0; week < 6; week++) {
    for (const day of [0, 2, 4]) steady.set(daysFrom("2026-10-05", week * 7 + day), 300);
  }
  const days = trainingLoadDays(steady, "2026-11-15");

  it("starts both averages at the first day's load, so Form starts at zero", () => {
    expect(days[0]).toEqual({ date: "2026-10-05", load: 300, fitness: 300, recentLoad: 300, form: 0 });
  });

  it("keeps a steady user's Fitness at their average day, and Form near zero, all through", () => {
    // 900 a week is about 128.6 a day
    const lastWeek = days.slice(-7);
    for (const { fitness } of lastWeek) expect(fitness).toBeGreaterThan(115);
    for (const { fitness } of lastWeek) expect(fitness).toBeLessThan(145);
    const averageForm = lastWeek.reduce((sum, { form }) => sum + form, 0) / lastWeek.length;
    expect(Math.abs(averageForm)).toBeLessThan(10);
  });

  it("still takes Form below zero for a week of twice the usual load", () => {
    const jumped = new Map(steady);
    for (const day of [0, 2, 4]) jumped.set(daysFrom("2026-11-16", day), 600);
    expect(trainingLoadDays(jumped, "2026-11-22").at(-1)!.form).toBeLessThan(-20);
  });
});
