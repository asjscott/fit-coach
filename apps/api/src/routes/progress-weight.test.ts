import { WeightTrend } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ONBOARDED_PROFILE, type TestUser, useRouteTestApi } from "../test/route-test-api";

const api = useRouteTestApi();

const trend = async (user: TestUser) => {
  const { statusCode, body } = await user.get("/progress/weight");
  expect(statusCode).toBe(200);
  return WeightTrend.parse(body);
};

const weighIn = async (user: TestUser, date: string, kg: number) =>
  expect((await user.put(`/weigh-ins/${date}`, { weight: kg, unit: "kg" })).statusCode).toBe(200);

// The server's clock only, so nothing waiting on a timer stops. Weigh-ins are only loggable for the last 7 days, so
// tests walk the clock forward a week at a time. Test users are in UTC
const setNow = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00Z`));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Wednesday 2 September 2026: onboarding weighs in at 80 kg that day
  setNow("2026-09-02");
});
afterEach(() => void vi.useRealTimers());

// A user who onboarded at 80 kg on Wednesday 2 September, then weighed in each Wednesday after at these weights
async function weighedInWeekly(kgs: number[]) {
  const user = await api.signIn();
  for (const [i, kg] of kgs.entries()) {
    const date = `2026-09-${String(9 + 7 * i).padStart(2, "0")}`;
    setNow(date);
    await weighIn(user, date, kg);
  }
  return user;
}

describe("GET /progress/weight", () => {
  // Spec #214 story 10: a point for each weekly Weigh-in, in date order
  it("answers every Weigh-in oldest first, with its week and kg", async () => {
    const user = await weighedInWeekly([79.4, 79]);

    expect((await trend(user)).weighIns).toEqual([
      { date: "2026-09-02", week: "2026-08-31", kg: 80 },
      { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
      { date: "2026-09-16", week: "2026-09-14", kg: 79 },
    ]);
  });

  // Spec #214 story 12: the headline without reading the chart
  it("answers the change since the first Weigh-in and over the last 4 weeks", async () => {
    // 2 Sep 80, 9 Sep 79.6, 16 Sep 79.2, 23 Sep 79, 30 Sep 78.4: 4 weeks before 30 Sep's week is 2 Sep's
    const user = await weighedInWeekly([79.6, 79.2, 79, 78.4]);
    setNow("2026-10-07");
    await weighIn(user, "2026-10-07", 78.8);

    // 7 Oct less 2 Sep, and 7 Oct less 9 Sep
    expect(await trend(user)).toMatchObject({ sinceFirstKg: -1.2, lastFourWeeksKg: -0.8 });
  });

  it("takes the last 4 weeks from the latest Weigh-in at least 4 weeks before, when a week was missed", async () => {
    const user = await api.signIn();
    setNow("2026-09-30");
    await weighIn(user, "2026-09-30", 81);
    setNow("2026-10-07");
    await weighIn(user, "2026-10-07", 82.5);

    // 9 Sep's week has no Weigh-in, so the one before it, 2 Sep's, is the start
    expect(await trend(user)).toMatchObject({ sinceFirstKg: 2.5, lastFourWeeksKg: 2.5 });
  });

  it("has no change over the last 4 weeks until a Weigh-in is 4 weeks old", async () => {
    const user = await weighedInWeekly([79.5, 79]);

    expect(await trend(user)).toMatchObject({ sinceFirstKg: -1, lastFourWeeksKg: null });
  });

  // Spec #214 story 16: one Weigh-in is no trend
  it("has no changes with only the first Weigh-in", async () => {
    const user = await api.signIn();

    expect(await trend(user)).toEqual({
      weighIns: [{ date: "2026-09-02", week: "2026-08-31", kg: 80 }],
      sinceFirstKg: null,
      lastFourWeeksKg: null,
    });
  });

  // Spec #214 story 18: a replaced or late Weigh-in shows in its own week
  it("shows a replaced Weigh-in in its week, and a late one in its own week", async () => {
    const user = await weighedInWeekly([79.4]);
    setNow("2026-09-21");
    // Monday 21 September, then the Sunday before it, late for its week
    await weighIn(user, "2026-09-21", 79.2);
    await weighIn(user, "2026-09-20", 79.3);
    // Replaces the Monday's in the same week
    setNow("2026-09-23");
    await weighIn(user, "2026-09-23", 79);

    expect((await trend(user)).weighIns).toEqual([
      { date: "2026-09-02", week: "2026-08-31", kg: 80 },
      { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
      { date: "2026-09-20", week: "2026-09-14", kg: 79.3 },
      { date: "2026-09-23", week: "2026-09-21", kg: 79 },
    ]);
  });

  // Spec #214: users never mix
  it("keeps each user's Weigh-ins to themselves", async () => {
    const user = await api.signIn();
    const other = await api.signIn({ profile: { ...ONBOARDED_PROFILE, weightKg: 70 } });
    await weighIn(user, "2026-09-02", 79);

    expect((await trend(other)).weighIns).toEqual([{ date: "2026-09-02", week: "2026-08-31", kg: 70 }]);
    expect((await trend(user)).weighIns).toEqual([{ date: "2026-09-02", week: "2026-08-31", kg: 79 }]);
  });

  it("answers no Weigh-ins before onboarding", async () => {
    const user = await api.signIn({ onboarded: false });

    expect(await trend(user)).toEqual({ weighIns: [], sinceFirstKg: null, lastFourWeeksKg: null });
  });
});
