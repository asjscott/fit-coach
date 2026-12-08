import { randomUUID } from "node:crypto";
import type { Activity, Food, Set, WeekSummary, Workout } from "@fit/shared";
import { dayAfter, weekdayOf } from "@fit/engines";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestUser, ONBOARDED_PROFILE, useRouteTestApi } from "../test/route-test-api";
import { assessmentWorkout } from "../test/workouts";

const api = useRouteTestApi();

// The server's clock only, so nothing waiting on a timer stops
const setNow = (iso: string) => vi.setSystemTime(new Date(iso));
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

// Weeks of November 2026: Monday 2 (onboarding, a Wednesday), Monday 9 and Monday 16
const ONBOARDED = "2026-11-04T12:00:00Z";

// A user onboarded at this moment, in this timezone
async function signInAt(iso = ONBOARDED, timeZone = "UTC", profile = ONBOARDED_PROFILE) {
  setNow(iso);
  const user = await api.signIn({ profile });
  expect((await user.patch("/user", { timeZone })).statusCode).toBe(200);
  return user;
}

const set = (loggedAt: string): Set => ({ kind: "external", kg: 14, reps: 10, loggedAt });

// A Workout started at this moment, an hour long, of so many Sets of goblet squats (quads and glutes)
async function trainAt(user: TestUser, iso: string, sets = 3, slug = "goblet-squat") {
  setNow(iso);
  const startedAt = new Date(iso);
  const endedAt = new Date(startedAt.getTime() + 60 * 60 * 1000).toISOString();
  const workout: Workout = {
    id: randomUUID(),
    startedAt: startedAt.toISOString(),
    endedAt,
    workoutExercises: [{ slug, loadType: "external", sets: Array.from({ length: sets }, () => set(endedAt)) }],
  };
  expect((await user.post("/workouts", workout)).statusCode).toBe(201);
}

// 200 kcal and 10 g of protein per 100 g
const rice: Food = {
  source: "usda",
  id: "rice",
  name: "rice",
  per100g: { kcal: 200, proteinG: 10, carbsG: 0, fatG: 0, fibreG: 0 },
  servings: [],
};

// Food logged for a date, at this moment
async function eatAt(user: TestUser, iso: string, date: string, grams: number) {
  setNow(iso);
  const { statusCode } = await user.post(`/days/${date}/food-entries`, {
    meal: "lunch",
    food: rice,
    portion: { grams },
  });
  expect(statusCode).toBe(201);
}

// A Workout started at this moment, an hour long, of these Exercises' Sets as [kg, reps]
async function liftAt(user: TestUser, iso: string, exercises: Record<string, [number, number][]>) {
  setNow(iso);
  const startedAt = new Date(iso);
  const endedAt = new Date(startedAt.getTime() + 60 * 60 * 1000).toISOString();
  const workout: Workout = {
    id: randomUUID(),
    startedAt: startedAt.toISOString(),
    endedAt,
    workoutExercises: Object.entries(exercises).map(([slug, sets]) => ({
      slug,
      loadType: "external",
      sets: sets.map(([kg, reps]) => ({ kind: "external", kg, reps, loggedAt: endedAt })),
    })),
  };
  expect((await user.post("/workouts", workout)).statusCode).toBe(201);
}

// An Activity that ended at this moment, logged then, for its date in UTC (the test users' timezone)
async function activityAt(user: TestUser, iso: string, fields: Pick<Activity, "type" | "minutes" | "effort">) {
  setNow(iso);
  const activity: Activity = { id: randomUUID(), ...fields, date: iso.slice(0, 10), endedAt: iso, loggedAt: iso };
  expect((await user.post("/activities", activity)).statusCode).toBe(201);
}

// The harness's dumbbells-at-home user, assessed on Friday 6 November 2026, so their Block starts on Monday 2 November
// and its deload week is the week of Monday 30 November. The row's Working Level is 14 kg × 8 and the goblet squat's
// 12 kg × 8; the floor press's best is 12 kg × 5
async function assessedUser() {
  const user = await signInAt();
  setNow("2026-11-06T12:00:00Z");
  expect((await user.post("/workouts", assessmentWorkout(3))).statusCode).toBe(201);
  return user;
}

async function checkInOn(user: TestUser, date: string, sleep: number, energy: number, soreness: number) {
  setNow(`${date}T08:00:00Z`);
  const checkedInAt = new Date().toISOString();
  expect((await user.put(`/check-ins/${date}`, { sleep, energy, soreness, checkedInAt })).statusCode).toBe(200);
}

async function weighInOn(user: TestUser, date: string, weight: number) {
  setNow(`${date}T08:00:00Z`);
  expect((await user.put(`/weigh-ins/${date}`, { weight, unit: "kg" })).statusCode).toBe(200);
}

const dayAfterDays = (date: string, days: number) =>
  Array.from({ length: days }).reduce<string>((day) => dayAfter(day), date);

async function summary(user: TestUser, monday: string) {
  const { statusCode, body } = await user.get(`/week-summaries/${monday}`);
  expect(statusCode).toBe(200);
  return body as WeekSummary;
}

// ONBOARDED_PROFILE's targets in 2026 (days.test.ts): 2650 kcal, its range 2520 to 2780, and 160 g of protein, its
// range 144 to 192. Its Weekly Budget, building muscle 3 days a week: 14 Sets for each of the 6 main Muscles, 9 for side
// delts and abs, and 5 for calves, so 9 Muscles
describe("GET /week-summaries/:monday", () => {
  it("sums up a full week", async () => {
    const user = await signInAt();
    await trainAt(user, "2026-11-09T08:00:00Z", 14);
    await trainAt(user, "2026-11-11T08:00:00Z");
    await trainAt(user, "2026-11-13T08:00:00Z");
    // 2650 kcal and 132.5 g, then 2600 kcal and 130 g: only the logged days count
    await eatAt(user, "2026-11-10T20:00:00Z", "2026-11-10", 1325);
    await eatAt(user, "2026-11-12T20:00:00Z", "2026-11-12", 1300);

    setNow("2026-11-16T12:00:00Z");
    expect(await summary(user, "2026-11-09")).toEqual({
      monday: "2026-11-09",
      sunday: "2026-11-15",
      seen: false,
      partWeek: false,
      workouts: { done: 3, planned: 3 },
      streak: 1,
      kcal: {
        average: 2625,
        min: 2520,
        max: 2780,
        state: "in",
        days: [
          { date: "2026-11-10", kcal: 2650, state: "in" },
          { date: "2026-11-12", kcal: 2600, state: "in" },
        ],
      },
      protein: { average: 131, min: 144, max: 192, state: "below" },
      // 20 Sets of goblet squats: quads and glutes at 20, abs at 10
      weeklyBudget: {
        met: 3,
        muscles: 9,
        short: [
          { muscle: "hamstrings", sets: 0, budget: 14 },
          { muscle: "chest", sets: 0, budget: 14 },
          { muscle: "lats", sets: 0, budget: 14 },
          { muscle: "upper_back", sets: 0, budget: 14 },
          { muscle: "side_delts", sets: 0, budget: 9 },
          { muscle: "calves", sets: 0, budget: 5 },
        ],
      },
      coach: {
        sentence: "A full week.",
        line: "Every Workout done, and calories in range but protein short.",
      },
    });
  });

  // Short of daysPerWeek − 1, so the streak broke, and no food logged, so there's nothing to say about it
  it("sums up a short week, leaving out the food with none logged", async () => {
    const user = await signInAt();
    await trainAt(user, "2026-11-10T08:00:00Z");

    setNow("2026-11-16T12:00:00Z");
    expect(await summary(user, "2026-11-09")).toEqual({
      monday: "2026-11-09",
      sunday: "2026-11-15",
      seen: false,
      partWeek: false,
      workouts: { done: 1, planned: 3 },
      streak: 0,
      weeklyBudget: { met: 0, muscles: 9, short: expect.any(Array) },
      coach: { sentence: "A short week.", line: "1 of 3 Workouts done." },
    });
  });

  // Onboarded on a Wednesday: 5 days of 7 left, so 3 days a week plans 2 Workouts
  it("pro-rates the Workouts planned in the part first week, from the day the user onboarded", async () => {
    const user = await signInAt();

    setNow("2026-11-09T12:00:00Z");
    expect(await summary(user, "2026-11-02")).toMatchObject({
      monday: "2026-11-02",
      partWeek: true,
      workouts: { done: 0, planned: 2 },
      streak: 0,
    });
  });

  // Onboarded on Monday 2 November, the whole week was the user's: planned in full, and counted in the streak
  it("counts the first week in full when the user onboarded on its Monday", async () => {
    const user = await signInAt("2026-11-02T08:00:00Z");
    await trainAt(user, "2026-11-03T08:00:00Z");
    await trainAt(user, "2026-11-05T08:00:00Z");

    setNow("2026-11-09T12:00:00Z");
    expect(await summary(user, "2026-11-02")).toMatchObject({
      monday: "2026-11-02",
      partWeek: false,
      workouts: { done: 2, planned: 3 },
      streak: 1,
      coach: { sentence: "A short week." },
    });
  });

  // 17 Sets of goblet squats: quads and glutes at 17, over their 14, and abs at 8.5, just short of their 9
  it("lists the Muscles short of their Weekly Budget with their credited Sets, leaving out those that met it", async () => {
    const user = await signInAt();
    await trainAt(user, "2026-11-09T08:00:00Z", 14);
    await trainAt(user, "2026-11-11T08:00:00Z", 3);

    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "2026-11-09")).weeklyBudget).toEqual({
      met: 2,
      muscles: 9,
      short: [
        { muscle: "hamstrings", sets: 0, budget: 14 },
        { muscle: "chest", sets: 0, budget: 14 },
        { muscle: "lats", sets: 0, budget: 14 },
        { muscle: "upper_back", sets: 0, budget: 14 },
        { muscle: "side_delts", sets: 0, budget: 9 },
        { muscle: "abs", sets: 8.5, budget: 9 },
        { muscle: "calves", sets: 0, budget: 5 },
      ],
    });
  });

  it("follows food logged late for a day of the week", async () => {
    const user = await signInAt();
    await eatAt(user, "2026-11-10T20:00:00Z", "2026-11-10", 1325);
    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "2026-11-09")).kcal).toMatchObject({ average: 2650, state: "in" });

    // Logged on Monday for the Saturday before
    await eatAt(user, "2026-11-16T12:00:00Z", "2026-11-14", 500);

    expect((await summary(user, "2026-11-09")).kcal).toMatchObject({ average: 1825, state: "below" });
  });

  it("answers no summary for a week before the user onboarded, one not yet started, or a date not a Monday", async () => {
    const user = await signInAt();
    setNow("2026-11-16T12:00:00Z");

    for (const monday of ["2026-10-26", "2026-11-23", "2026-11-10"]) {
      expect((await user.get(`/week-summaries/${monday}`)).statusCode).toBe(404);
    }
  });
});

// Spec #246 stories 36 to 38, #99: an Activity's minutes counted beside the Week Ledger, against 150 a week (ADR 0012)
describe("GET /week-summaries/:monday, its Conditioning Minutes", () => {
  // A Hard 30 counts 60, a Moderate 45 counts 45 and an Easy 90 counts 45: the budget met. The Activities of the weeks
  // either side don't count
  it("counts the week's Activities in moderate-equivalent minutes against 150", async () => {
    const user = await signInAt();
    await activityAt(user, "2026-11-08T18:00:00Z", { type: "run", minutes: 60, effort: "hard" });
    await activityAt(user, "2026-11-10T18:00:00Z", { type: "run", minutes: 30, effort: "hard" });
    await activityAt(user, "2026-11-12T07:00:00Z", { type: "ride", minutes: 45, effort: "moderate" });
    await activityAt(user, "2026-11-15T18:00:00Z", { type: "hike", minutes: 90, effort: "easy" });
    await activityAt(user, "2026-11-16T07:00:00Z", { type: "swim", minutes: 30, effort: "moderate" });

    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "2026-11-09")).conditioning).toEqual({ minutes: 150, budget: 150 });
  });

  // Story 38 and ADR 0012: no Sets to the Week Ledger, and none of the Workouts done. An Easy 45 counts 22.5, rounded
  it("credits no Sets and counts no Workouts for an Activity, and leaves the row out of a week with none", async () => {
    const user = await signInAt();
    await activityAt(user, "2026-11-10T18:00:00Z", { type: "run", minutes: 45, effort: "easy" });

    setNow("2026-11-16T12:00:00Z");
    const week = await summary(user, "2026-11-09");
    expect(week.conditioning).toEqual({ minutes: 23, budget: 150 });
    expect(week.workouts.done).toBe(0);
    expect(week).not.toHaveProperty("weeklyBudget");
    expect(await summary(user, "2026-11-02")).not.toHaveProperty("conditioning");
  });
});

// Spec #246 stories 48 and 49, #253: a line when the week's Training Load jumped past the 4 weeks before (ADR 0012).
// Each hour's Workout is a Training Load of 300 (60 minutes at 5, with no answer at Finish), one a week from Monday 2
// November for 4 weeks
describe("GET /week-summaries/:monday, its Training Load jump", () => {
  async function fourSteadyWeeks(firstDay = "2026-11-02") {
    const user = await signInAt(`${firstDay}T07:00:00Z`);
    for (const day of [firstDay, "2026-11-09", "2026-11-16", "2026-11-23"]) await trainAt(user, `${day}T08:00:00Z`);
    return user;
  }

  it("says when the week's load is over 130% of the 4 weeks before's, Activities counted", async () => {
    const user = await fourSteadyWeeks();
    // 300 and a Moderate hour's run's 300: 200% of 300
    await trainAt(user, "2026-11-30T08:00:00Z");
    await activityAt(user, "2026-12-02T18:00:00Z", { type: "run", minutes: 60, effort: "moderate" });

    setNow("2026-12-06T19:00:00Z");
    const { trainingLoadJump } = await summary(user, "2026-11-30");
    expect(trainingLoadJump).toEqual({ percent: 200, line: expect.stringContaining("200%") });
  });

  it("says nothing of a week like the 4 before it", async () => {
    const user = await fourSteadyWeeks();
    await trainAt(user, "2026-11-30T08:00:00Z");

    setNow("2026-12-06T19:00:00Z");
    expect(await summary(user, "2026-11-30")).not.toHaveProperty("trainingLoadJump");
  });

  // Story 48: a cold start never reads as a jump
  it("says nothing until there are 4 weeks of history before the week", async () => {
    // The first Workout on a Tuesday: under 4 weeks before Monday 30 November
    const user = await fourSteadyWeeks("2026-11-03");
    await trainAt(user, "2026-11-30T08:00:00Z");
    await trainAt(user, "2026-12-02T08:00:00Z");
    await trainAt(user, "2026-12-04T08:00:00Z");

    setNow("2026-12-06T19:00:00Z");
    expect(await summary(user, "2026-11-30")).not.toHaveProperty("trainingLoadJump");
  });
});

describe("GET /week-summaries/:monday, its progress", () => {
  it("lists the week's PRs and the Working Levels that moved up or down", async () => {
    const user = await assessedUser();
    // Every Set at the row's target: up 1 rep. The floor press beats its best. Two Misses in a row on the goblet
    // squat: its target down 2 reps, as a Load Step down is too big
    await liftAt(user, "2026-11-10T08:00:00Z", {
      "one-arm-dumbbell-row": [
        [14, 8],
        [14, 8],
      ],
      "dumbbell-floor-press": [[14, 6]],
      "goblet-squat": [
        [12, 5],
        [12, 5],
      ],
    });
    await liftAt(user, "2026-11-12T08:00:00Z", {
      "goblet-squat": [
        [12, 5],
        [12, 5],
      ],
    });

    setNow("2026-11-16T12:00:00Z");
    const { prs, moves, coach } = await summary(user, "2026-11-09");
    expect(prs).toEqual([{ slug: "dumbbell-floor-press", measure: "e1rm", best: 16.8, previous: 14 }]);
    expect(moves).toEqual([
      { slug: "one-arm-dumbbell-row", direction: "up", change: "target-up", level: { unit: "kg", kg: 14, reps: 9 } },
      { slug: "goblet-squat", direction: "down", change: "target-down", level: { unit: "kg", kg: 12, reps: 6 } },
    ]);
    expect(coach.sentence).toBe("A short week, but a PR.");
  });

  it("leaves out the PRs and moves of a week with none", async () => {
    const user = await assessedUser();
    await trainAt(user, "2026-11-10T08:00:00Z", 3, "dumbbell-lateral-raise");
    setNow("2026-11-16T12:00:00Z");

    const week = await summary(user, "2026-11-09");

    expect(week).not.toHaveProperty("prs");
    expect(week).not.toHaveProperty("moves");
  });
});

describe("GET /week-summaries/:monday, the deload week", () => {
  it("says the Block's deload week is one, and no other week", async () => {
    const user = await assessedUser();
    await trainAt(user, "2026-11-24T08:00:00Z");
    await trainAt(user, "2026-12-01T08:00:00Z");

    setNow("2026-12-07T12:00:00Z");
    const deload = await summary(user, "2026-11-30");
    expect(deload.deload).toBe(true);
    expect(deload.coach.sentence).toBe("A deload week, lighter on purpose.");
    expect(await summary(user, "2026-11-23")).not.toHaveProperty("deload");
  });

  it("has no deload week before the first Assessment", async () => {
    const user = await signInAt();
    await trainAt(user, "2026-12-01T08:00:00Z");

    setNow("2026-12-07T12:00:00Z");
    expect(await summary(user, "2026-11-30")).not.toHaveProperty("deload");
  });
});

describe("GET /week-summaries/:monday, the body", () => {
  it("gives the change since the Weigh-in before, and the average Readiness against the week before", async () => {
    const user = await signInAt();
    expect((await user.patch("/user", { unit: "kg" })).statusCode).toBe(200);
    // Readiness is sleep + energy + (6 − soreness): 9 the week before, then 12 and 13
    await checkInOn(user, "2026-11-05", 3, 3, 3);
    await checkInOn(user, "2026-11-10", 4, 4, 2);
    await checkInOn(user, "2026-11-12", 5, 4, 2);
    // From the 80 kg the user onboarded with
    await weighInOn(user, "2026-11-12", 79.6);
    await trainAt(user, "2026-11-13T08:00:00Z");

    setNow("2026-11-16T12:00:00Z");
    const week = await summary(user, "2026-11-09");
    expect(week.weighIn).toEqual({ kg: 79.6, changeKg: -0.4 });
    expect(week.readiness).toEqual({ average: 12.5, previous: 9 });
    expect(week.coach.line).toBe("1 of 3 Workouts done, and 0.4 kg down.");
  });

  // Spec #226: each week's weight is the average of its Weigh-ins
  it("gives the change in weekly average with several Weigh-ins a week", async () => {
    const user = await signInAt();
    expect((await user.patch("/user", { unit: "kg" })).statusCode).toBe(200);
    // With the 80 kg the user onboarded with on 4 November: 80 and 79 average 79.5
    await weighInOn(user, "2026-11-06", 79);
    // 79.4 and 79 average 79.2: 0.3 down, where 12 November's alone would read 0.5 down from the 79 before it
    await weighInOn(user, "2026-11-10", 79.4);
    await weighInOn(user, "2026-11-12", 79);

    setNow("2026-11-16T12:00:00Z");
    const week = await summary(user, "2026-11-09");
    expect(week.weighIn).toEqual({ kg: 79.2, changeKg: -0.3 });
  });

  it("leaves out the Weigh-in and Readiness of a week with no Weigh-in and no Check-ins", async () => {
    const user = await signInAt();
    await checkInOn(user, "2026-11-05", 3, 3, 3);
    await trainAt(user, "2026-11-10T08:00:00Z");

    setNow("2026-11-23T12:00:00Z");
    const week = await summary(user, "2026-11-16");
    expect(week).not.toHaveProperty("weighIn");
    expect(week).not.toHaveProperty("readiness");
  });

  it("gives Readiness without the week before when that week had no Check-ins", async () => {
    const user = await signInAt();
    await checkInOn(user, "2026-11-10", 4, 4, 2);

    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "2026-11-09")).readiness).toEqual({ average: 12 });
  });

  it("gives no Weigh-in change for the first Weigh-in", async () => {
    const user = await signInAt();

    setNow("2026-11-09T12:00:00Z");
    expect(await summary(user, "2026-11-02")).not.toHaveProperty("weighIn");
  });
});

// Spec #226 stories 38, 39 and 36: the Goal Check as of the week's Sunday, worked out live
describe("GET /week-summaries/:monday, the Goal Check", () => {
  // build_muscle, from the 80 kg the user onboarded with on 4 November, 0.2 kg a week up: 0.2 of the mean 80.2 is 0.25%
  // a week, inside build_muscle's +0.1 to +0.5%
  it("judges the Weigh-ins up to the week's Sunday, leaving out later ones", async () => {
    const user = await signInAt();
    await weighInOn(user, "2026-11-11", 80.2);
    await weighInOn(user, "2026-11-18", 80.4);
    // After the week of 16 November: it doesn't count for that week
    await weighInOn(user, "2026-11-24", 83);

    setNow("2026-11-25T12:00:00Z");
    const week = await summary(user, "2026-11-16");
    expect(week.goalCheck).toEqual({
      verdict: "on_track",
      wording: "On track",
      percentPerWeek: 0.25,
      targetRate: { min: 0.1, max: 0.5 },
    });
    expect(week.coach.sentence).toBe("A quiet week, and on track: 0.25% up a week.");
  });

  it("has no verdict in a week while one of its last 3 weeks has no Weigh-in", async () => {
    const user = await signInAt();
    await weighInOn(user, "2026-11-11", 80.2);

    setNow("2026-11-16T12:00:00Z");
    // The weeks of 26 October and 2 November go into the week of 9 November's: the first has none
    const week = await summary(user, "2026-11-09");
    expect(week).not.toHaveProperty("goalCheck");
    expect(week.coach.sentence).toBe("A quiet week.");
  });

  // Spec #226 story 38: the weeks before it have a Weigh-in each, but its own has none
  it("has no verdict in a week with no Weigh-in of its own", async () => {
    const user = await signInAt();
    await weighInOn(user, "2026-11-11", 80.2);
    await weighInOn(user, "2026-11-18", 80.4);

    setNow("2026-11-30T12:00:00Z");
    const week = await summary(user, "2026-11-23");
    expect(week).not.toHaveProperty("goalCheck");
    expect(week.coach.sentence).toBe("A quiet week.");
  });

  it("counts a Weigh-in logged late for the week", async () => {
    const user = await signInAt();
    await weighInOn(user, "2026-11-11", 80.2);
    setNow("2026-11-23T12:00:00Z");
    expect(await summary(user, "2026-11-16")).not.toHaveProperty("goalCheck");

    // Logged on Monday 23 November, for Wednesday 18
    setNow("2026-11-23T13:00:00Z");
    expect((await user.put("/weigh-ins/2026-11-18", { weight: 80.4, unit: "kg" })).statusCode).toBe(200);
    expect((await summary(user, "2026-11-16")).goalCheck).toMatchObject({ verdict: "on_track", percentPerWeek: 0.25 });
  });

  it("judges each user's own Weigh-ins", async () => {
    const user = await signInAt();
    await weighInOn(user, "2026-11-11", 80.2);
    await weighInOn(user, "2026-11-18", 80.4);
    const other = await signInAt("2026-11-04T13:00:00Z");

    setNow("2026-11-23T12:00:00Z");
    expect(await summary(other, "2026-11-16")).not.toHaveProperty("goalCheck");
  });
});

describe("GET /week-summaries/:monday, each day's kcal", () => {
  it("gives each logged day's kcal against its own range", async () => {
    const user = await signInAt();
    // 1000 kcal, 2650 kcal and 3000 kcal, against 2520 to 2780
    await eatAt(user, "2026-11-09T20:00:00Z", "2026-11-09", 500);
    await eatAt(user, "2026-11-11T20:00:00Z", "2026-11-11", 1325);
    await eatAt(user, "2026-11-15T20:00:00Z", "2026-11-15", 1500);

    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "2026-11-09")).kcal?.days).toEqual([
      { date: "2026-11-09", kcal: 1000, state: "below" },
      { date: "2026-11-11", kcal: 2650, state: "in" },
      { date: "2026-11-15", kcal: 3000, state: "over" },
    ]);
  });
});

// Spec #214 story 39 and ADR 0010. ONBOARDED_PROFILE's Activity Level estimate is 2,406 kcal and its kcal target 2,650
// (measured-tdee.test.ts); from a starting kcal the target is that × 1.1 to 10 kcal. The user weighs in at 80 kg every
// Monday from onboarding on Monday 2 November and eats 2,700 kcal a day until 29 November, so Measured TDEE is 2,700
// from the 4th Weigh-in, on 23 November, until logging lapses below 80% on 14 December
describe("GET /week-summaries/:monday, the targets change", () => {
  it("has targetsChange in a week the targets moved, or Measured TDEE started or stopped, and not otherwise", async () => {
    const user = await signInAt("2026-11-02T12:00:00Z");
    for (let day = 0; day < 50; day++) {
      const date = dayAfterDays("2026-11-02", day);
      if (weekdayOf(date) === "monday") await weighInOn(user, date, 80);
      if (date < "2026-11-30") await eatAt(user, `${date}T20:00:00Z`, date, 1350);
    }

    setNow("2026-12-22T12:00:00Z");
    const changes = Object.fromEntries(
      await Promise.all(
        ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"].map(
          async (monday) => [monday, (await summary(user, monday)).targetsChange] as const,
        ),
      ),
    );
    const value = { kind: "value", kcal: 2700 };
    expect(changes).toEqual({
      // 3 Weigh-ins: not yet, and the targets on the estimate
      "2026-11-16": undefined,
      // Started, starting from 2,406 + 150 = 2,556: 2,810 kcal
      "2026-11-23": {
        why: "started",
        changeKcal: 160,
        measuredTdee: value,
        line: "Your targets went up 160 kcal: your data says you burn 2,700 a day.",
      },
      // Landing on 2,700: 2,970 kcal
      "2026-11-30": {
        why: "changed",
        changeKcal: 160,
        measuredTdee: value,
        line: "Your targets went up 160 kcal: your data says you burn 2,700 a day.",
      },
      // Still 2,700, exactly 80% of days logged: nothing changed
      "2026-12-07": undefined,
      // Stopped, back to 2,550: 2,810 kcal
      "2026-12-14": {
        why: "stopped",
        changeKcal: -160,
        measuredTdee: { kind: "under_80_percent_logged", loggedDays: 28, days: 42 },
        line: "Your targets went down 160 kcal, back towards your Activity Level's estimate: your Weigh-ins and food no longer say what you burn.",
      },
      // Back on the estimate, 2,406: 2,650 kcal
      "2026-12-21": {
        why: "back_to_estimate",
        changeKcal: -160,
        measuredTdee: { kind: "under_80_percent_logged", loggedDays: 28, days: 49 },
        line: "Your targets went down 160 kcal, back towards your Activity Level's estimate.",
      },
    });
  });
});

describe("GET /week-summaries/latest", () => {
  // Sunday 15 November 2026, 6 pm in Los Angeles, is 02:00 on Monday 16 in UTC
  it("answers the week before until 6 pm on Sunday in the user's timezone, then the week ending", async () => {
    const user = await signInAt(ONBOARDED, "America/Los_Angeles");

    setNow("2026-11-16T01:59:00Z");
    expect((await summary(user, "latest")).monday).toBe("2026-11-02");

    setNow("2026-11-16T02:00:00Z");
    expect((await summary(user, "latest")).monday).toBe("2026-11-09");

    // Monday in Los Angeles, and still the week just ended
    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "latest")).monday).toBe("2026-11-09");
  });

  it("answers no summary while the week just ended is before the user onboarded", async () => {
    const user = await signInAt();

    expect((await user.get("/week-summaries/latest")).statusCode).toBe(404);
  });
});

describe("PUT /week-summaries/:monday/seen", () => {
  it("marks the week seen", async () => {
    const user = await signInAt();
    setNow("2026-11-16T12:00:00Z");
    expect((await summary(user, "latest")).seen).toBe(false);

    expect((await user.put("/week-summaries/2026-11-09/seen", {})).statusCode).toBe(204);

    expect((await summary(user, "latest")).seen).toBe(true);
  });

  it("keeps seen for each user and each week", async () => {
    const user = await signInAt();
    const other = await signInAt();
    setNow("2026-11-16T12:00:00Z");

    await user.put("/week-summaries/2026-11-09/seen", {});

    expect((await summary(user, "2026-11-09")).seen).toBe(true);
    expect((await summary(user, "2026-11-02")).seen).toBe(false);
    expect((await summary(other, "2026-11-09")).seen).toBe(false);
  });

  it("changes nothing when sent again", async () => {
    const user = await signInAt();
    setNow("2026-11-16T12:00:00Z");
    await user.put("/week-summaries/2026-11-09/seen", {});
    const once = await summary(user, "2026-11-09");

    setNow("2026-11-17T12:00:00Z");
    expect((await user.put("/week-summaries/2026-11-09/seen", {})).statusCode).toBe(204);

    expect(await summary(user, "2026-11-09")).toEqual(once);
  });
});
