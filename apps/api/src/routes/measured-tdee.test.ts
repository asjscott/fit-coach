import { dayAfter, weekdayOf } from "@fit/engines";
import type { Day, Food, User } from "@fit/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRouteTestApi } from "../test/route-test-api";

// Measured TDEE (spec #214, ADR 0010) through Weigh-ins, food logging, GET /days and GET /user

const api = useRouteTestApi();

type Signed = Awaited<ReturnType<typeof api.signIn>>;

// ONBOARDED_PROFILE is 80 kg, 180 cm, born 1990, male, building muscle and lightly active: in 2026 its Activity Level
// estimate is 1,750 × 1.375 = 2,406 kcal, and its kcal target 2,406.25 × 1.1 = 2,650 (days.test.ts). From a starting
// kcal the target is that × 1.1 to 10 kcal
const ESTIMATE = 2406;
const ON_ESTIMATE = 2650;

// Only Date, so nothing waiting on a timer stops. Noon UTC, the users' timezone
const setNow = (date: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(`${date}T12:00:00Z`);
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

const signInOn = async (date: string) => {
  setNow(date);
  return api.signIn();
};

const weighIn = async (user: Signed, date: string, kg = 80) =>
  expect((await user.put(`/weigh-ins/${date}`, { weight: kg, unit: "kg" })).statusCode).toBe(200);

type Living = {
  // The kcal logged that day, or null for no Food Entry
  eats?: (date: string) => number | null;
  // Whether the user weighs in that day, at 80 kg; Mondays unless said
  weighsIn?: (date: string) => boolean;
  // Whether the user logs water that day
  drinks?: (date: string) => boolean;
};
const isMonday = (date: string) => weekdayOf(date) === "monday";

// Walks the clock a day at a time from `from` to `to`, the user logging each day as it comes, since Weigh-ins and food
// are only loggable for the last 7 days
async function live(user: Signed, from: string, to: string, { eats, weighsIn = isMonday, drinks }: Living) {
  for (let date = from; date <= to; date = dayAfter(date)) {
    setNow(date);
    if (weighsIn(date)) await weighIn(user, date);
    const kcal = eats?.(date) ?? null;
    if (kcal !== null) {
      const logged = await user.post(`/days/${date}/food-entries`, {
        meal: "lunch",
        food: rice,
        portion: { grams: kcal / 2 },
      });
      expect(logged.statusCode).toBe(201);
    }
    if (drinks?.(date)) expect((await user.put(`/days/${date}/water`, { waterMl: 500 })).statusCode).toBe(200);
  }
}

const kcalOn = async (user: Signed, date = "today") => ((await user.get(`/days/${date}`)).body as Day).targets.kcal;
const targetsStart = async (user: Signed) => ((await user.get("/user")).body as User).targetsStart;

// Onboarded on Monday 2 November 2026, which is the first Weigh-in
const START = "2026-11-02";

describe("Measured TDEE", () => {
  // Stories 22, 27, 31 and 32. Eating 2,700 kcal a day at a steady 80 kg: Measured TDEE is 2,700
  it("leaves the targets on the estimate until it qualifies, then moves them at most 150 kcal a week", async () => {
    const user = await signInOn(START);
    const eats = () => 2700;

    await live(user, START, "2026-11-22", { eats });
    expect(await kcalOn(user)).toBe(ON_ESTIMATE);
    expect(await targetsStart(user)).toEqual({
      measuredTdee: { kind: "not_enough_weigh_ins", weighIns: 3, needed: 4 },
      estimateKcal: ESTIMATE,
      startingKcal: ESTIMATE,
      awaitingWeighIn: false,
    });

    // The 4th Weigh-in, 21 days after the first: 2,406 + 150 = 2,556, × 1.1 = 2,811.6
    await live(user, "2026-11-23", "2026-11-23", { eats });
    expect(await kcalOn(user)).toBe(2810);
    expect(await targetsStart(user)).toEqual({
      measuredTdee: { kind: "value", kcal: 2700 },
      estimateKcal: ESTIMATE,
      startingKcal: 2556,
      awaitingWeighIn: false,
    });

    // Logging food all week doesn't move them again
    await live(user, "2026-11-24", "2026-11-29", { eats });
    expect(await kcalOn(user)).toBe(2810);

    // The next Weigh-in lands on it, being within 150: 2,700 × 1.1
    await live(user, "2026-11-30", "2026-11-30", { eats });
    expect(await kcalOn(user)).toBe(2970);
    expect((await targetsStart(user))?.startingKcal).toBe(2700);

    // Story 34: days already kept stand
    expect(await kcalOn(user, "2026-11-20")).toBe(ON_ESTIMATE);
    expect(await kcalOn(user, "2026-11-25")).toBe(2810);
  });

  // Story 33: food logged until 29 November only. On 7 December that's 28 of 35 days, exactly 80%; on 14 December 28
  // of 42. Back to the estimate 150 kcal a week: 2,700, 2,550, then 2,406, where the targets follow the estimate again
  it("goes back to the estimate, at most 150 kcal a week, when logging lapses", async () => {
    const user = await signInOn(START);
    const eats = (date: string) => (date < "2026-11-30" ? 2700 : null);

    await live(user, START, "2026-12-07", { eats });
    expect(await kcalOn(user)).toBe(2970);

    await live(user, "2026-12-08", "2026-12-14", { eats });
    // 2,550 × 1.1 = 2,805, halves up
    expect(await kcalOn(user)).toBe(2810);
    expect(await targetsStart(user)).toEqual({
      measuredTdee: { kind: "under_80_percent_logged", loggedDays: 28, days: 42 },
      estimateKcal: ESTIMATE,
      startingKcal: 2550,
      awaitingWeighIn: false,
    });

    await live(user, "2026-12-15", "2026-12-21", { eats });
    expect(await kcalOn(user)).toBe(ON_ESTIMATE);
    expect((await targetsStart(user))?.startingKcal).toBe(ESTIMATE);

    // Back on the estimate, the targets follow the Activity Level again straight away: 1,750 × 1.55 × 1.1 = 2,983.75
    await user.patch("/user", { profile: { activityLevel: "active" } });
    expect(await kcalOn(user)).toBe(2980);
  });

  // Story 28: a Weigh-in for last week, logged late, recalculates this week's value, not last week's
  it("recalculates only the latest week for a late Weigh-in", async () => {
    const user = await signInOn(START);
    const skipsWeek3 = (date: string) => isMonday(date) && date !== "2026-11-16";

    await live(user, START, "2026-11-23", { eats: () => 2700, weighsIn: skipsWeek3 });
    expect(await kcalOn(user)).toBe(ON_ESTIMATE);

    setNow("2026-11-24");
    await weighIn(user, "2026-11-22");
    expect(await kcalOn(user)).toBe(2810);
    expect((await targetsStart(user))?.measuredTdee).toEqual({ kind: "value", kcal: 2700 });
  });

  // Story 36: what's missing, and story 26: the value ignored and why. The targets stay on the estimate meanwhile
  describe("GET /user reports why there's none", () => {
    // Onboarding's Weigh-in moves nothing, so the next one is still awaited
    it("says how many Weigh-ins so far from the first", async () => {
      const user = await signInOn(START);

      expect(await targetsStart(user)).toEqual({
        measuredTdee: { kind: "not_enough_weigh_ins", weighIns: 1, needed: 4 },
        estimateKcal: ESTIMATE,
        startingKcal: ESTIMATE,
        awaitingWeighIn: true,
      });
    });

    // Spec #226: onboarded on a Sunday, then Weigh-ins on three Mondays, 15 days apart, are 4 weeks with a Weigh-in,
    // whose window runs from the first week's Monday, 2 November, to the last's: food on 15 of its 21 days
    it("counts the weeks from the first week's Monday, however late in it the first Weigh-in was", async () => {
      const user = await signInOn("2026-11-08");

      await live(user, "2026-11-08", "2026-11-23", { eats: () => 2700 });

      expect((await targetsStart(user))?.measuredTdee).toEqual({
        kind: "under_80_percent_logged",
        loggedDays: 15,
        days: 21,
      });
      expect(await kcalOn(user)).toBe(ON_ESTIMATE);
    });

    // Story 23 and Nutrition History: water alone isn't a Food Entry. Food on 16 of the 21 days, water on the rest
    it("says how many days had food logged, not counting days with only water", async () => {
      const user = await signInOn(START);
      const eats = (date: string) => (date >= "2026-11-07" ? 2700 : null);

      await live(user, START, "2026-11-23", { eats, drinks: (date) => eats(date) === null });

      expect((await targetsStart(user))?.measuredTdee).toEqual({
        kind: "under_80_percent_logged",
        loggedDays: 16,
        days: 21,
      });
    });

    // Story 25: 1,500 kcal is 38% under the estimate
    it("says when it's too far from the estimate, with the value it would have been", async () => {
      const user = await signInOn(START);

      await live(user, START, "2026-11-23", { eats: () => 1500 });

      expect(await targetsStart(user)).toEqual({
        measuredTdee: { kind: "outside_guard", kcal: 1500, estimateKcal: ESTIMATE },
        estimateKcal: ESTIMATE,
        startingKcal: ESTIMATE,
        awaitingWeighIn: false,
      });
      expect(await kcalOn(user)).toBe(ON_ESTIMATE);
    });
  });

  // Data logged before Measured TDEE began: it's worked out as the data says, but only a Weigh-in moves the targets
  it("says the targets wait for the next Weigh-in before any has moved them", async () => {
    const user = await signInOn(START);
    await live(user, START, "2026-11-23", { eats: () => 2700 });
    await forgetMeasuredTdeeWeeks(user);

    expect(await targetsStart(user)).toEqual({
      measuredTdee: { kind: "value", kcal: 2700 },
      estimateKcal: ESTIMATE,
      startingKcal: ESTIMATE,
      awaitingWeighIn: true,
    });

    await live(user, "2026-11-24", "2026-11-30", { eats: () => 2700 });
    expect(await targetsStart(user)).toEqual({
      measuredTdee: { kind: "value", kcal: 2700 },
      estimateKcal: ESTIMATE,
      startingKcal: 2556,
      awaitingWeighIn: false,
    });
  });

  // Story 41
  it("works each user's out from their own data only", async () => {
    setNow(START);
    const eater = await api.signIn();
    const other = await api.signIn();

    // Side by side, a day at a time: only the first logs food
    for (let date = START; date <= "2026-11-23"; date = dayAfter(date)) {
      await live(eater, date, date, { eats: () => 2700 });
      await live(other, date, date, {});
    }

    expect(await kcalOn(eater)).toBe(2810);
    expect(await kcalOn(other)).toBe(ON_ESTIMATE);
    expect((await targetsStart(other))?.measuredTdee).toEqual({
      kind: "under_80_percent_logged",
      loggedDays: 0,
      days: 21,
    });
  });
});

// Removes the user's Measured TDEE weeks, as for a user whose Weigh-ins were all logged before Measured TDEE began.
// Imported here, not at the top, as the database client reads MONGODB_URI when it loads
async function forgetMeasuredTdeeWeeks(user: Signed) {
  const { db } = await import("../db");
  await db.collection("measuredTdee").deleteMany({ clerkUserId: user.id });
}
