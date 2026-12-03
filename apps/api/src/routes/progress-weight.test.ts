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
  // Spec #226 story 9: a dot for each Weigh-in, in date order
  it("answers every Weigh-in oldest first, with its week and kg", async () => {
    const user = await weighedInWeekly([79.4, 79]);

    expect((await trend(user)).weighIns).toEqual([
      { date: "2026-09-02", week: "2026-08-31", kg: 80 },
      { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
      { date: "2026-09-16", week: "2026-09-14", kg: 79 },
    ]);
  });

  // Spec #214 story 12: the headline without reading the chart
  it("answers the change since the first week and over the last 4 weeks", async () => {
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
      weeklyAverages: [{ week: "2026-08-31", kg: 80 }],
      sinceFirstKg: null,
      lastFourWeeksKg: null,
      targetBand: null,
    });
  });

  // Spec #226 story 11: the Target Rate over the 4 weeks to the latest Weigh-in
  it("answers the Goal's Target Rate band, from the Goal Check's line 28 days before the latest Weigh-in", async () => {
    // build_muscle: 80, 79.6, 79.2 and 78.8 on Wednesdays 2 to 23 September fall 0.4 kg a week, through 80.4 on 26
    // August; 0.1 to 0.5% of 80.4 kg
    const user = await weighedInWeekly([79.6, 79.2, 78.8]);

    expect((await trend(user)).targetBand).toEqual({
      from: "2026-08-26",
      kg: 80.4,
      kgPerWeek: { min: 0.08, max: 0.402 },
    });
  });

  // Spec #214 story 18 and #226 story 4: a late Weigh-in shows in its own week, and a replaced one on its own day
  it("shows a late Weigh-in in its own week, and a replaced one on its day", async () => {
    const user = await weighedInWeekly([79.4]);
    setNow("2026-09-21");
    // Monday 21 September, then the Sunday before it, late for its week
    await weighIn(user, "2026-09-21", 79.2);
    await weighIn(user, "2026-09-20", 79.3);
    // Kept beside the Monday's, then replaced the same day
    setNow("2026-09-23");
    await weighIn(user, "2026-09-23", 79);
    await weighIn(user, "2026-09-23", 78.8);

    expect((await trend(user)).weighIns).toEqual([
      { date: "2026-09-02", week: "2026-08-31", kg: 80 },
      { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
      { date: "2026-09-20", week: "2026-09-14", kg: 79.3 },
      { date: "2026-09-21", week: "2026-09-21", kg: 79.2 },
      { date: "2026-09-23", week: "2026-09-21", kg: 78.8 },
    ]);
  });

  // Spec #226 stories 9 and 10: the line and the headlines are each week's average
  it("answers each week's average, and the headlines from them, with several Weigh-ins a week", async () => {
    const user = await api.signIn();
    // With 2 Sep's 80: 80, 79.6 and 79.4 average 79.667
    setNow("2026-09-04");
    await weighIn(user, "2026-09-03", 79.6);
    await weighIn(user, "2026-09-04", 79.4);
    setNow("2026-09-30");
    // 79 and 78.4 average 78.7; 78.4 alone would read 1.267 down
    await weighIn(user, "2026-09-28", 79);
    await weighIn(user, "2026-09-30", 78.4);

    expect(await trend(user)).toMatchObject({
      weeklyAverages: [
        { week: "2026-08-31", kg: 79.667 },
        { week: "2026-09-28", kg: 78.7 },
      ],
      sinceFirstKg: -0.967,
      lastFourWeeksKg: -0.967,
    });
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

    expect(await trend(user)).toEqual({
      weighIns: [],
      weeklyAverages: [],
      sinceFirstKg: null,
      lastFourWeeksKg: null,
      targetBand: null,
    });
  });
});
