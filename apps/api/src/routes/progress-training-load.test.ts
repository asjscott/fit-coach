import { randomUUID } from "node:crypto";
import { type Activity, TrainingLoad } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestUser, useRouteTestApi } from "../test/route-test-api";
import { at, upload } from "../test/uploads";
import { held, hoursAgo, lifted } from "../test/workouts";

const api = useRouteTestApi();

const trainingLoad = async (user: TestUser) => {
  const { statusCode, body } = await user.get("/progress/training-load");
  expect(statusCode).toBe(200);
  return TrainingLoad.parse(body);
};

// The server's clock only, at noon UTC on the day. Workouts and Activities are only loggable for recent days, so tests
// walk the clock forward. Test users are in UTC
const setNow = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00Z`));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Monday 2 November 2026
  setNow("2026-11-02");
});
afterEach(() => void vi.useRealTimers());

// An hour's strength Workout that started an hour ago, how hard as given
const strength = (howHard?: number) =>
  at(1, [{ slug: "goblet-squat", sets: [lifted(12, 10), lifted(12, 10)] }], howHard === undefined ? {} : { howHard });

// An Activity that ended now, on today's date in UTC
const activity = (fields: Partial<Activity> = {}): Activity => ({
  id: randomUUID(),
  type: "run",
  minutes: 45,
  effort: "moderate",
  date: hoursAgo(0).slice(0, 10),
  endedAt: hoursAgo(0),
  loggedAt: hoursAgo(0),
  ...fields,
});

const logActivity = async (user: TestUser, fields: Partial<Activity>) =>
  expect((await user.post("/activities", activity(fields))).statusCode).toBe(201);

// The first day's Training Load, 4 weeks on, when the chart shows
async function firstDayLoad(user: TestUser) {
  setNow("2026-11-30");
  const load = await trainingLoad(user);
  if (load.state !== "ready") throw new Error(`expected the chart, got ${JSON.stringify(load)}`);
  return load.days[0]!.load;
}

// Spec #246 stories 42 to 48, #252: Training Load, Fitness, Recent Load and Form on Progress,
// worked out live (ADR 0012)
describe("GET /progress/training-load", () => {
  it("charts each day from the first Workout: Fitness, Recent Load and Form, weighted over 42 and 7 days", async () => {
    const user = await api.signIn();
    // 60 minutes at 8: a Training Load of 480
    await upload(user, strength(8));

    setNow("2026-11-30");
    const load = await trainingLoad(user);

    expect(load.state).toBe("ready");
    if (load.state !== "ready") return;
    expect(load.days).toHaveLength(29);
    // The day itself: both averages are its load so far, so Form is 0 (TL4)
    expect(load.days[0]).toEqual({ date: "2026-11-02", load: 480, fitness: 480, recentLoad: 480, form: 0 });
    // A day later each weighs the two days by its own weight: 480 × 41/42 ÷ (1 + 41/42), and 480 × 6/7 ÷ (1 + 6/7)
    expect(load.days[1]).toEqual({ date: "2026-11-03", load: 0, fitness: 237.1, recentLoad: 221.5, form: 15.6 });
    expect(load.days.at(-1)!.date).toBe("2026-11-30");
  });

  // Story 43, and story 46: Workouts uploaded without it, from before the question, count at 5 too
  it("counts a Workout without how hard at 5", async () => {
    const user = await api.signIn();
    await upload(user, strength());

    expect(await firstDayLoad(user)).toBe(300);
  });

  // Story 44: a Recovery Workout is 2, whatever the phone sends
  it("counts a Recovery Workout at 2", async () => {
    const user = await api.signIn();
    await upload(user, at(1, [{ slug: "walk", sets: [held(20 * 60)] }], { howHard: 6 }));

    expect(await firstDayLoad(user)).toBe(120);
  });

  // Story 45: Easy 3, Moderate 5, Hard 7
  it("counts an Activity's minutes by its Effort, beside the day's Workouts", async () => {
    const user = await api.signIn();
    await upload(user, strength(6));
    await logActivity(user, { minutes: 45, effort: "hard" });
    await logActivity(user, { type: "ride", minutes: 60, effort: "easy" });

    // 360 + 315 + 180
    expect(await firstDayLoad(user)).toBe(855);
  });

  // Story 48: never a cold start read as a jump
  it("waits for 4 weeks from the first Workout or Activity, saying when it will show", async () => {
    const user = await api.signIn();
    expect(await trainingLoad(user)).toEqual({ state: "waiting", from: null });

    await logActivity(user, { minutes: 30 });
    setNow("2026-11-29");
    expect(await trainingLoad(user)).toEqual({ state: "waiting", from: "2026-11-30" });

    setNow("2026-11-30");
    expect((await trainingLoad(user)).state).toBe("ready");
  });
});
