import { GoalCheck } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ONBOARDED_PROFILE, type TestUser, useRouteTestApi } from "../test/route-test-api";
import { at, upload } from "../test/uploads";
import { lifted } from "../test/workouts";

const api = useRouteTestApi();

const goalCheck = async (user: TestUser) => {
  const { statusCode, body } = await user.get("/progress/goal-check");
  expect(statusCode).toBe(200);
  return GoalCheck.parse(body);
};

const weighIn = async (user: TestUser, date: string, kg: number) =>
  expect((await user.put(`/weigh-ins/${date}`, { weight: kg, unit: "kg" })).statusCode).toBe(200);

// The server's clock only. Weigh-ins are only loggable for the last 7 days, so tests walk the clock forward. Test users
// are in UTC
const setNow = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00Z`));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Wednesday 2 September 2026: onboarding weighs in at 80 kg that day
  setNow("2026-09-02");
});
afterEach(() => void vi.useRealTimers());

// Weigh-ins on each date, the clock set to the day
async function weighsIn(user: TestUser, weighIns: [string, number][]) {
  for (const [date, kg] of weighIns) {
    setNow(date);
    await weighIn(user, date, kg);
  }
}

// Spec #226 stories 17 to 23, 26 to 28 and 36: the Goal Check on Progress, worked out live
describe("GET /progress/goal-check", () => {
  it("judges the rate fitted through the last 28 days against the Goal's Target Rate", async () => {
    // build_muscle, 80 kg on 2 September, then 0.2 kg a week up: 0.2 of the mean 80.3 is 0.25% a week
    const user = await api.signIn();
    await weighsIn(user, [
      ["2026-09-09", 80.2],
      ["2026-09-16", 80.4],
      ["2026-09-23", 80.6],
    ]);

    expect(await goalCheck(user)).toEqual({
      state: "verdict",
      verdict: "on_track",
      wording: "On track",
      percentPerWeek: 0.25,
      targetRate: { min: 0.1, max: 0.5 },
    });
  });

  it("says when a Goal is going the wrong way", async () => {
    const user = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal: "lose_fat" } });
    await weighsIn(user, [
      ["2026-09-09", 80.4],
      ["2026-09-16", 80.8],
    ]);

    expect(await goalCheck(user)).toMatchObject({
      state: "verdict",
      verdict: "wrong_way",
      wording: "Going the wrong way",
      targetRate: { min: -1, max: -0.5 },
    });
  });

  // Spec #226 stories 21 and 22: at least one Weigh-in a week
  it("names the earliest of the last 3 weeks with no Weigh-in", async () => {
    const user = await api.signIn();
    await weighsIn(user, [["2026-09-16", 79.6]]);

    expect(await goalCheck(user)).toEqual({
      state: "missing_week",
      week: "2026-09-07",
      wording: "Weigh in every week to see if you're on track: none in the week of 7 Sep",
      targetRate: { min: 0.1, max: 0.5 },
    });
  });

  // 7 Dec manual checks: a new account isn't told to weigh in for weeks before it started
  it("counts a new account's weeks with a Weigh-in so far", async () => {
    const user = await api.signIn();

    expect(await goalCheck(user)).toEqual({
      state: "missing_week",
      wording: "Weigh in each week for 3 weeks to see if you're on track (1 of 3 so far)",
      targetRate: { min: 0.1, max: 0.5 },
    });
  });

  // 7 Dec manual checks: once Weigh-ins stop, it says since when, not a gap in the weeks before the last one
  it("says when the last Weigh-in was, with none this week or last", async () => {
    const user = await api.signIn();
    await weighsIn(user, [
      ["2026-09-09", 80.2],
      ["2026-09-16", 80.4],
    ]);
    // Thursday 1 October: none in the weeks of 21 or 28 September
    setNow("2026-10-01");

    expect(await goalCheck(user)).toEqual({
      state: "missing_week",
      wording: "No Weigh-in since 16 Sep: weigh in every week to see if you're on track",
      targetRate: { min: 0.1, max: 0.5 },
    });
  });

  // Spec #226 story 23: as of the data now
  it("counts a Weigh-in logged late for its week", async () => {
    const user = await api.signIn();
    await weighsIn(user, [["2026-09-16", 80.4]]);
    // Thursday 10 September, logged on the 16th
    await weighIn(user, "2026-09-10", 80.2);

    expect(await goalCheck(user)).toMatchObject({ state: "verdict" });
  });

  // Spec #226 story 63
  it("keeps each user's Weigh-ins to themselves", async () => {
    const user = await api.signIn();
    const other = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal: "recomp" } });
    await weighsIn(user, [
      ["2026-09-09", 80.2],
      ["2026-09-16", 80.4],
    ]);

    expect(await goalCheck(user)).toMatchObject({ state: "verdict" });
    expect(await goalCheck(other)).toMatchObject({ state: "missing_week", targetRate: { min: -0.25, max: 0.25 } });
  });

  // Spec #226 stories 24, 25, 30, 31 and 35: Waist, Body Fat and strength with the verdict
  describe("with Waist, Body Fat and strength", () => {
    const measured = async (user: TestUser, date: string, kg: number, waist: number, bodyFatPercent: number) => {
      setNow(date);
      const body = { weight: kg, unit: "kg", waist, bodyFatPercent };
      expect((await user.put(`/weigh-ins/${date}`, body)).statusCode).toBe(200);
    };
    // A goblet squat of 5 reps at this load, the day before the clock
    const squats = async (user: TestUser, date: string, kg: number) => {
      setNow(date);
      await upload(user, at(24, [{ slug: "goblet-squat", sets: [lifted(kg, 5)] }]));
    };

    // 80 kg from 2 September, onboarding's, to 30 September, with a Waist and Body Fat on the 9th and 30th:
    // each down 1 over 21 days, 1.33 over 28. The goblet squat is up from 1 September, in the 28 days before the 28 up
    // to the 30th, to 23 September
    async function recompUser(goal: "recomp" | "build_muscle") {
      const user = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal } });
      await squats(user, "2026-09-02", 20);
      await measured(user, "2026-09-09", 80, 90, 20);
      await weighsIn(user, [["2026-09-16", 80]]);
      await squats(user, "2026-09-24", 22);
      await weighsIn(user, [["2026-09-23", 80]]);
      await measured(user, "2026-09-30", 80, 89, 19);
      return user;
    }

    it("judges recomp with weight steady on the Waist and Body Fat, naming what improved", async () => {
      expect(await goalCheck(await recompUser("recomp"))).toEqual({
        state: "verdict",
        verdict: "on_track",
        // The Waist in inches, as the user shows loads in lb: 1.33 cm is 0.52 in
        wording: "On track: weight steady, Waist down 0.5 in, Body Fat down 1.3%, 1 of 1 Exercises up",
        percentPerWeek: 0,
        targetRate: { min: -0.25, max: 0.25 },
        waist: { direction: "down", change: -1.33 },
        bodyFat: { direction: "down", change: -1.33 },
        strength: { up: 1, down: 0, compared: 1 },
      });
    });

    it("gives build_muscle the strength signal only", async () => {
      expect(await goalCheck(await recompUser("build_muscle"))).toEqual({
        state: "verdict",
        verdict: "slower",
        wording: "Slower than planned: 0% a week, 1 of 1 Exercises up",
        percentPerWeek: 0,
        targetRate: { min: 0.1, max: 0.5 },
        strength: { up: 1, down: 0, compared: 1 },
      });
    });
  });

  it("is a 403 before onboarding", async () => {
    const user = await api.signIn({ onboarded: false });

    expect((await user.get("/progress/goal-check")).statusCode).toBe(403);
  });
});
