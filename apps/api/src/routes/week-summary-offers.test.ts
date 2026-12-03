import { dayAfter, weekdayOf } from "@fit/engines";
import type { Day, Food, User, WeekSummary } from "@fit/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type TestUser, useRouteTestApi } from "../test/route-test-api";

// The Coach's advice after 3 weeks off track, and the calorie step it offers (spec #226 stories 41 to 55, ADR 0011),
// through Weigh-ins, food logging, GET and POST /week-summaries, GET /days and PATCH /user

const api = useRouteTestApi();

// Only Date, so nothing waiting on a timer stops. The users' timezone is UTC
const setNow = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(iso);
};
afterEach(() => void vi.useRealTimers());

// 200 kcal per 100 g, so 1 g is 2 kcal
const rice: Food = {
  source: "usda",
  id: "rice",
  name: "rice",
  per100g: { kcal: 200, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 },
  servings: [],
};

const kcalOn = async (user: TestUser, date = "today") => ((await user.get(`/days/${date}`)).body as Day).targets.kcal;

// Walks the clock a day at a time from `from` to `to`, at noon: the user weighs in at a steady 80 kg each Monday and,
// from `eatsFrom`, eats exactly that day's kcal target, so the food is in range every day it's logged
async function live(user: TestUser, from: string, to: string, eatsFrom = from) {
  for (let date = from; date <= to; date = dayAfter(date)) {
    setNow(`${date}T12:00:00Z`);
    if (weekdayOf(date) === "monday") {
      expect((await user.put(`/weigh-ins/${date}`, { weight: 80, unit: "kg" })).statusCode).toBe(200);
    }
    if (date < eatsFrom) continue;
    const grams = (await kcalOn(user)) / 2;
    const logged = await user.post(`/days/${date}/food-entries`, { meal: "lunch", food: rice, portion: { grams } });
    expect(logged.statusCode).toBe(201);
  }
}

async function summary(user: TestUser, monday: string) {
  const { statusCode, body } = await user.get(`/week-summaries/${monday}`);
  expect(statusCode).toBe(200);
  return body as WeekSummary;
}

const answer = (user: TestUser, monday: string, answer: "accepted" | "not_now") =>
  user.post(`/week-summaries/${monday}/offer`, { answer });

const profileOf = async (user: TestUser) => ((await user.get("/user")).body as User).profile;

// ONBOARDED_PROFILE builds muscle at 80 kg: its Activity Level estimate is 2,406 kcal and its target 110% of it, 2,650.
// Onboarded on Monday 2 November 2026, its first Weigh-in. Holding at 80 kg is slower than planned (under +0.1% a week)
// from the week of 16 November, the first with 3 weeks of Weigh-ins, so the week of 30 November is the third Week
// Summary in a row with that verdict.
// Eating 2,650 a day, Measured TDEE is 2,650 at the Weigh-in of 23 November, and the targets start 150 kcal towards it,
// from 2,556: 110% is 2,810 kcal. At 30 November's it's (21 × 2,650 + 7 × 2,810) ÷ 28 = 2,690, now within 150 kcal:
// 110% is 2,959, 2,960 kcal
const START = "2026-11-02";
const WEEK = "2026-11-30";
const SUNDAY = "2026-12-06";

async function heldSteady(eatsFrom = START) {
  setNow(`${START}T12:00:00Z`);
  const user = await api.signIn();
  await live(user, START, SUNDAY, eatsFrom);
  return user;
}

describe("GET /week-summaries/:monday, 3 weeks off track", () => {
  // Food only from 16 November: all 21 days of the 3 weeks, but 14 of Measured TDEE's 28, so it's never in use
  it("waits for Measured TDEE before offering anything", async () => {
    const user = await heldSteady("2026-11-16");

    const week = await summary(user, WEEK);
    expect(week.goalCheck).toMatchObject({ verdict: "slower" });
    expect(week.offTrackLine).toBe("Your Daily Targets will correct themselves once there's 4 weeks of data.");
    expect(week).not.toHaveProperty("offer");
  });

  // 2,690 × 115% = 3,093.5: 3,090 kcal
  it("offers to raise the calories a step once the targets start from Measured TDEE", async () => {
    const user = await heldSteady();
    expect(await kcalOn(user)).toBe(2960);

    const week = await summary(user, WEEK);
    expect(week.offer).toEqual({
      kind: "kcal_up",
      line: "You've hit your calories and gained slower than planned for 3 weeks. Raise your target by 5%, to 3,090 kcal a day from tomorrow?",
      kcalPercent: { from: 110, to: 115 },
      kcal: 3090,
      answer: null,
    });
    expect(week).not.toHaveProperty("offTrackLine");
    // The week before has only 2 Week Summaries with a verdict up to it
    expect(await summary(user, "2026-11-23")).not.toHaveProperty("offer");
  });
});

describe("POST /week-summaries/:monday/offer", () => {
  // Story 52
  it("accepted, steps the calories from the next day, leaving today's and past days' as they were", async () => {
    const user = await heldSteady();

    const { statusCode, body } = await answer(user, WEEK, "accepted");
    expect(statusCode).toBe(200);
    expect((body as WeekSummary).offer).toMatchObject({ kind: "kcal_up", answer: "accepted", kcal: 3090 });
    expect(await profileOf(user)).toMatchObject({ kcalPercent: 115 });
    expect(await kcalOn(user)).toBe(2960);
    expect(await kcalOn(user, "2026-11-29")).toBe(2810);

    setNow("2026-12-07T12:00:00Z");
    expect(await kcalOn(user)).toBe(3090);
    expect(await kcalOn(user, "2026-12-06")).toBe(2960);
    expect(await kcalOn(user, "2026-11-29")).toBe(2810);
  });

  // Stories 48 and 49
  it("not now, changes nothing", async () => {
    const user = await heldSteady();

    const { statusCode, body } = await answer(user, WEEK, "not_now");
    expect(statusCode).toBe(200);
    expect((body as WeekSummary).offer).toMatchObject({ kind: "kcal_up", answer: "not_now" });
    expect(await profileOf(user)).not.toHaveProperty("kcalPercent");
    setNow("2026-12-07T12:00:00Z");
    expect(await kcalOn(user)).toBe(2960);
  });

  it("is answered once, and reads back answered", async () => {
    const user = await heldSteady();
    expect((await answer(user, WEEK, "not_now")).statusCode).toBe(200);

    expect((await answer(user, WEEK, "accepted")).statusCode).toBe(409);
    expect((await answer(user, WEEK, "not_now")).statusCode).toBe(409);
    expect((await summary(user, WEEK)).offer).toMatchObject({ answer: "not_now" });
    expect(await profileOf(user)).not.toHaveProperty("kcalPercent");
  });

  it("is a 404 for a week with no offer, and for another user's", async () => {
    const user = await heldSteady();
    const other = await api.signIn();

    expect((await answer(user, "2026-11-23", "accepted")).statusCode).toBe(404);
    expect((await answer(other, WEEK, "accepted")).statusCode).toBe(404);
    expect(await profileOf(other)).not.toHaveProperty("kcalPercent");
    expect((await summary(user, WEEK)).offer).toMatchObject({ answer: null });
  });
});

describe("PATCH /user, the calorie step", () => {
  const accepted = async () => {
    const user = await heldSteady();
    expect((await answer(user, WEEK, "accepted")).statusCode).toBe(200);
    setNow("2026-12-07T12:00:00Z");
    expect(await kcalOn(user)).toBe(3090);
    return user;
  };

  // Story 53
  it("resets it with a kcalPercent of null, back to the Goal's percentage", async () => {
    const user = await accepted();

    expect((await user.patch("/user", { profile: { kcalPercent: null } })).statusCode).toBe(200);
    expect(await profileOf(user)).not.toHaveProperty("kcalPercent");
    expect(await kcalOn(user)).toBe(2960);
  });

  it("can't be set by hand", async () => {
    const user = await accepted();

    expect((await user.patch("/user", { profile: { kcalPercent: 70 } })).statusCode).toBe(400);
    // Left out, as the profile leaves out any field it doesn't take
    await user.patch("/user", { profile: { kcalPercentFrom: "2026-12-08" } });
    expect(await profileOf(user)).toMatchObject({ kcalPercent: 115, kcalPercentFrom: "2026-12-07" });
  });

  // Story 55. Recomp is 100% of 2,690 kcal
  it("is cleared by a change of Goal, and kept when the Goal is sent unchanged", async () => {
    const user = await accepted();

    expect((await user.patch("/user", { profile: { goal: "build_muscle" } })).statusCode).toBe(200);
    expect(await profileOf(user)).toMatchObject({ kcalPercent: 115 });
    expect((await user.patch("/user", { profile: { goal: "recomp" } })).statusCode).toBe(200);
    const profile = await profileOf(user);
    expect(profile).not.toHaveProperty("kcalPercent");
    expect(profile).not.toHaveProperty("kcalPercentFrom");
    expect(await kcalOn(user)).toBe(2690);
  });
});

// A Week Summary is judged against the Goal the user had when it was due, at 6 pm on its Sunday, so answering an offer
// or changing Goal later leaves the weeks before as they were (ADR 0011). Each is read on the Monday after WEEK
describe("A past week's Week Summary, once the Goal or the calories change", () => {
  const WEEKS = ["2026-11-16", "2026-11-23", WEEK];

  // Everything but the offer, which the answer changes, and whether it's been seen
  const judged = async (user: TestUser) =>
    Promise.all(WEEKS.map(async (monday) => ({ ...(await summary(user, monday)), offer: undefined, seen: undefined })));

  // A Goal Weight just under the weeks' steady 80 kg, so WEEK offers the switch to recomp, ahead of the calorie step
  async function reachedGoalWeight() {
    const user = await heldSteady();
    expect((await user.patch("/user", { profile: { goalWeightKg: 79.5 }, unit: "kg" })).statusCode).toBe(200);
    setNow("2026-12-07T12:00:00Z");
    expect((await summary(user, WEEK)).offer).toMatchObject({ kind: "switch_to_recomp", answer: null });
    return user;
  }

  // Build_muscle holding steady is slower than planned, where recomp would be on track; Measured TDEE's move from
  // 2,556 to 2,690 kcal is 150 kcal at 110%, where it would be 130 at recomp's 100%
  it("stays as judged after accepting the switch to recomp", async () => {
    const user = await reachedGoalWeight();
    const before = await judged(user);
    expect(before[2]).toMatchObject({ goalCheck: { verdict: "slower" }, targetsChange: { changeKcal: 150 } });

    expect((await answer(user, WEEK, "accepted")).statusCode).toBe(200);
    expect((await profileOf(user)).goal).toBe("recomp");
    expect(await judged(user)).toEqual(before);
  });

  it("stays as judged after a change of Goal on Profile", async () => {
    const user = await reachedGoalWeight();
    const before = await judged(user);

    expect((await user.patch("/user", { profile: { goal: "recomp" } })).statusCode).toBe(200);
    expect(await judged(user)).toEqual(before);
    expect(await summary(user, WEEK)).not.toHaveProperty("offer");
  });

  it("stays as judged after accepting a calorie step", async () => {
    const user = await heldSteady();
    setNow("2026-12-07T12:00:00Z");
    const before = await judged(user);

    expect((await answer(user, WEEK, "accepted")).statusCode).toBe(200);
    expect(await judged(user)).toEqual(before);
  });

  // The Week Summary is due at 6 pm on its Sunday: a change of Goal before then is the week's own
  it("takes a change of Goal made before its Sunday evening", async () => {
    const user = await heldSteady();
    setNow(`${SUNDAY}T17:00:00Z`);
    expect((await user.patch("/user", { profile: { goal: "recomp" } })).statusCode).toBe(200);

    setNow("2026-12-07T12:00:00Z");
    expect((await summary(user, WEEK)).goalCheck).toMatchObject({ verdict: "on_track" });
    expect((await summary(user, "2026-11-23")).goalCheck).toMatchObject({ verdict: "slower" });
  });
});

// A change of Goal starts a new count of 3 weeks, as an answered offer does: the weeks due before it aren't counted, so
// there's no advice until 3 Week Summaries under the new Goal (spec #226 stories 54 and 55, ADR 0011)
describe("GET /week-summaries/:monday, after a change of Goal", () => {
  // Recomp from the start, holding steady on track; build_muscle from the Saturday of WEEK, before its Sunday 6 pm, so
  // WEEK is slower than planned and the 2 weeks before it on track
  it("offers nothing on the week of the change, though it's off track", async () => {
    setNow(`${START}T12:00:00Z`);
    const user = await api.signIn();
    expect((await user.patch("/user", { profile: { goal: "recomp" } })).statusCode).toBe(200);
    await live(user, START, "2026-12-04");
    setNow("2026-12-05T12:00:00Z");
    expect((await user.patch("/user", { profile: { goal: "build_muscle" } })).statusCode).toBe(200);
    await live(user, "2026-12-05", SUNDAY);

    setNow("2026-12-07T12:00:00Z");
    const week = await summary(user, WEEK);
    expect(week.goalCheck).toMatchObject({ verdict: "slower" });
    expect(week).not.toHaveProperty("offer");
    expect(week).not.toHaveProperty("offTrackLine");
    expect((await summary(user, "2026-11-23")).goalCheck).toMatchObject({ verdict: "on_track" });
  });
});
