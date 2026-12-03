import type { Day, User, WeekSummary } from "@fit/shared";
import { GoalCheck } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ONBOARDED_PROFILE, type TestUser, useRouteTestApi } from "../test/route-test-api";

// The Goal Weight (spec #226 stories 56 to 62), through PATCH /user, GET /days, GET /progress/goal-check and GET and
// POST /week-summaries

const api = useRouteTestApi();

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
    expect((await user.put(`/weigh-ins/${date}`, { weight: kg, unit: "kg" })).statusCode).toBe(200);
  }
}

const profileOf = async (user: TestUser) => ((await user.get("/user")).body as User).profile;

// The user's weights in kg, as the lines say them
async function setGoalWeight(user: TestUser, goalWeightKg: number | null) {
  const { statusCode } = await user.patch("/user", { profile: { goalWeightKg }, unit: "kg" });
  expect(statusCode).toBe(200);
}

async function summary(user: TestUser, monday: string) {
  const { statusCode, body } = await user.get(`/week-summaries/${monday}`);
  expect(statusCode).toBe(200);
  return body as WeekSummary;
}

const answer = (user: TestUser, monday: string, answer: "accepted" | "not_now") =>
  user.post(`/week-summaries/${monday}/offer`, { answer });

describe("PATCH /user's Goal Weight", () => {
  it("is kept, and cleared by null", async () => {
    const user = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal: "lose_fat" } });

    await setGoalWeight(user, 72.5);
    expect(await profileOf(user)).toMatchObject({ goalWeightKg: 72.5 });
    await setGoalWeight(user, null);
    expect(await profileOf(user)).not.toHaveProperty("goalWeightKg");
  });

  // Story 62
  it("is cleared by changing Goal, and kept when the Goal sent is the same", async () => {
    const user = await api.signIn();
    await setGoalWeight(user, 85);

    expect((await user.patch("/user", { profile: { goal: "build_muscle" } })).statusCode).toBe(200);
    expect(await profileOf(user)).toMatchObject({ goalWeightKg: 85 });
    expect((await user.patch("/user", { profile: { goal: "lose_fat" } })).statusCode).toBe(200);
    expect(await profileOf(user)).not.toHaveProperty("goalWeightKg");
  });

  // Story 57
  it("is a 400 for recomp and athletic", async () => {
    const user = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal: "recomp" } });

    expect((await user.patch("/user", { profile: { goalWeightKg: 75 } })).statusCode).toBe(400);
    const building = await api.signIn();
    expect((await building.patch("/user", { profile: { goal: "athletic", goalWeightKg: 75 } })).statusCode).toBe(400);
    expect(await profileOf(user)).not.toHaveProperty("goalWeightKg");
  });

  // Story 59: lose_fat at 80 kg sets 160 g; 2.0 g/kg of a 70 kg Goal Weight is 140 g
  it("sets lose_fat's protein from a lower Goal Weight", async () => {
    const user = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal: "lose_fat" } });
    const proteinG = async () => ((await user.get("/days/today")).body as Day).targets.proteinG;
    expect(await proteinG()).toBe(160);

    await setGoalWeight(user, 70);
    expect(await proteinG()).toBe(140);
  });
});

// Story 58
describe("GET /progress/goal-check with a Goal Weight", () => {
  // build_muscle, 80 kg on 2 September, then 0.2 kg a week up: 0.25% a week. The latest week's average is 80.6 kg,
  // 1.4 kg from 82 kg; at 0.25% of 80.6, 0.2015 kg a week, that's 6.9 weeks
  it("says roughly how many weeks away it is", async () => {
    const user = await api.signIn();
    await setGoalWeight(user, 82);
    await weighsIn(user, [
      ["2026-09-09", 80.2],
      ["2026-09-16", 80.4],
      ["2026-09-23", 80.6],
    ]);

    const { body } = await user.get("/progress/goal-check");
    expect(GoalCheck.parse(body)).toMatchObject({
      percentPerWeek: 0.25,
      goalWeight: { kg: 82, weeks: 7, line: "About 7 weeks to 82 kg at this rate" },
    });
  });
});

// Stories 60 and 61. build_muscle heading for 81 kg: the week of 7 September averages 81.5 kg, reaching it; the
// onboarding week's 80 kg doesn't
describe("The Week Summary once a week's average reaches the Goal Weight", () => {
  const REACHED = "2026-09-07";

  async function reached() {
    const user = await api.signIn();
    await setGoalWeight(user, 81);
    await weighsIn(user, [
      ["2026-09-07", 80.5],
      ["2026-09-09", 82.5],
    ]);
    setNow("2026-09-14");
    return user;
  }

  it("offers to switch the Goal to recomp", async () => {
    const user = await reached();

    expect((await summary(user, REACHED)).offer).toEqual({
      kind: "switch_to_recomp",
      line: "You've reached 81 kg. Switch your Goal to recomp?",
      answer: null,
    });
    expect(await summary(user, "2026-08-31")).not.toHaveProperty("offer");
  });

  // 79.8 and 82 average 80.9 kg
  it("offers nothing while the week's average is short of it, however heavy one Weigh-in", async () => {
    const user = await api.signIn();
    await setGoalWeight(user, 81);
    await weighsIn(user, [
      ["2026-09-07", 79.8],
      ["2026-09-09", 82],
    ]);
    setNow("2026-09-14");

    expect(await summary(user, REACHED)).not.toHaveProperty("offer");
  });

  it("accepted, switches the Goal to recomp, clearing the Goal Weight", async () => {
    const user = await reached();

    const { statusCode, body } = await answer(user, REACHED, "accepted");
    expect(statusCode).toBe(200);
    expect((body as WeekSummary).offer).toMatchObject({ kind: "switch_to_recomp", answer: "accepted" });
    const profile = await profileOf(user);
    expect(profile.goal).toBe("recomp");
    expect(profile).not.toHaveProperty("goalWeightKg");
  });

  it("declined, clears the Goal Weight, and isn't offered again", async () => {
    const user = await reached();

    const { statusCode, body } = await answer(user, REACHED, "not_now");
    expect(statusCode).toBe(200);
    expect((body as WeekSummary).offer).toMatchObject({ kind: "switch_to_recomp", answer: "not_now" });
    const profile = await profileOf(user);
    expect(profile.goal).toBe("build_muscle");
    expect(profile).not.toHaveProperty("goalWeightKg");

    await weighsIn(user, [["2026-09-14", 82]]);
    setNow("2026-09-21");
    expect(await summary(user, "2026-09-14")).not.toHaveProperty("offer");
    expect((await answer(user, REACHED, "accepted")).statusCode).toBe(409);
  });

  it("isn't offered once a Goal change clears the Goal Weight", async () => {
    const user = await reached();

    expect((await user.patch("/user", { profile: { goal: "lose_fat" } })).statusCode).toBe(200);
    expect(await summary(user, REACHED)).not.toHaveProperty("offer");
  });

  it("is a lose_fat user's once the average is at or under it", async () => {
    const user = await api.signIn({ profile: { ...ONBOARDED_PROFILE, goal: "lose_fat" } });
    await setGoalWeight(user, 79);
    await weighsIn(user, [
      ["2026-09-07", 79.5],
      ["2026-09-09", 78.5],
    ]);
    setNow("2026-09-14");

    expect((await summary(user, REACHED)).offer).toMatchObject({
      kind: "switch_to_recomp",
      line: "You've reached 79 kg. Switch your Goal to recomp?",
    });
  });
});
