import { GoalCheck } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ONBOARDED_PROFILE, type TestUser, useRouteTestApi } from "../test/route-test-api";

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

  it("is a 403 before onboarding", async () => {
    const user = await api.signIn({ onboarded: false });

    expect((await user.get("/progress/goal-check")).statusCode).toBe(403);
  });
});
