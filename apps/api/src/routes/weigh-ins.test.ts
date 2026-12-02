import { localDateOf, loggableDates, weekdayOf } from "@fit/engines";
import { bodyWeightInUnit, User, WeightTrend } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestUser, useRouteTestApi } from "../test/route-test-api";
import { assessedUser, workingLevels } from "../test/uploads";

const api = useRouteTestApi();

// Test users are in UTC until they send a timezone
const today = () => localDateOf(new Date(), "UTC");

const userOf = async (user: TestUser) => User.parse((await user.get("/user")).body);

describe("the first Weigh-in", () => {
  // Spec #158: onboarding's weight becomes a new user's first Weigh-in
  it("is the weight given at onboarding, dated the day they onboarded", async () => {
    const user = await api.signIn();

    const { latestWeighIn, weighedInThisWeek } = await userOf(user);

    expect(latestWeighIn).toEqual({ date: today(), kg: 80 });
    expect(weighedInThisWeek).toBe(true);
  });

  it("isn't there before onboarding", async () => {
    const user = await api.signIn({ onboarded: false });

    expect(await userOf(user)).toMatchObject({ latestWeighIn: null, weighedInThisWeek: false });
  });
});

// A timezone where today isn't a Sunday, so the last 7 days reach into last week. When it's Sunday in UTC, it's
// already Monday at UTC+14 from 10:00 UTC, and still Saturday at UTC−11 until 11:00 UTC
const notSundayTimeZone = () =>
  ["UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"].find(
    (timeZone) => weekdayOf(localDateOf(new Date(), timeZone)) !== "sunday",
  )!;

// Every Weigh-in the user has, oldest first, as the weight trend reads them
const weighInsOf = async (user: TestUser) => WeightTrend.parse((await user.get("/progress/weight")).body).weighIns;

// Spec #226 stories 1 to 4: any day, at most one a day
describe("Weigh-ins on any day", () => {
  // The server's clock only: Wednesday 16 September 2026, when onboarding weighs in at 80 kg. Test users are in UTC
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-16T12:00:00Z"));
  });
  afterEach(() => void vi.useRealTimers());

  it("keeps a Weigh-in on each day of a week", async () => {
    const user = await api.signIn();
    await user.put("/weigh-ins/2026-09-14", { weight: 81, unit: "kg" });

    await user.put("/weigh-ins/2026-09-15", { weight: 80.5, unit: "kg" });

    expect(await weighInsOf(user)).toEqual([
      { date: "2026-09-14", week: "2026-09-14", kg: 81 },
      { date: "2026-09-15", week: "2026-09-14", kg: 80.5 },
      { date: "2026-09-16", week: "2026-09-14", kg: 80 },
    ]);
  });

  it("replaces the day's Weigh-in with a second one that day", async () => {
    const user = await api.signIn();
    await user.put("/weigh-ins/2026-09-15", { weight: 80.5, unit: "kg" });

    const replaced = await user.put("/weigh-ins/2026-09-15", { weight: 80.2, unit: "kg" });

    expect(replaced.statusCode).toBe(200);
    expect(await weighInsOf(user)).toEqual([
      { date: "2026-09-15", week: "2026-09-14", kg: 80.2 },
      { date: "2026-09-16", week: "2026-09-14", kg: 80 },
    ]);
  });

  // The profile's weight is the latest Weigh-in by date, so one logged late for an earlier day doesn't replace it
  it("keeps the latest by date as the body weight when an earlier day's is logged after it", async () => {
    const user = await api.signIn();
    await user.put("/weigh-ins/2026-09-16", { weight: 82, unit: "kg" });

    const late = await user.put("/weigh-ins/2026-09-14", { weight: 79, unit: "kg" });

    expect(User.parse(late.body)).toMatchObject({
      latestWeighIn: { date: "2026-09-16", kg: 82 },
      weighedInThisWeek: true,
      profile: { weightKg: 82 },
    });
  });

  // Spec #226 story 3: this week has a Weigh-in whichever was logged last
  it("says the week has a Weigh-in after one is logged late for last week", async () => {
    const user = await api.signIn();
    await user.put("/weigh-ins/2026-09-16", { weight: 82, unit: "kg" });

    await user.put("/weigh-ins/2026-09-12", { weight: 81, unit: "kg" });

    expect(await userOf(user)).toMatchObject({ latestWeighIn: { date: "2026-09-16" }, weighedInThisWeek: true });
  });

  it("keeps each user's Weigh-ins on the same days apart", async () => {
    const user = await api.signIn();
    const other = await api.signIn();
    await user.put("/weigh-ins/2026-09-15", { weight: 81, unit: "kg" });
    await other.put("/weigh-ins/2026-09-15", { weight: 70, unit: "kg" });

    await user.put("/weigh-ins/2026-09-14", { weight: 82, unit: "kg" });

    expect(await weighInsOf(other)).toEqual([
      { date: "2026-09-15", week: "2026-09-14", kg: 70 },
      { date: "2026-09-16", week: "2026-09-14", kg: 80 },
    ]);
    expect((await weighInsOf(user)).map(({ date }) => date)).toEqual(["2026-09-14", "2026-09-15", "2026-09-16"]);
  });

  // Spec #226: the one-a-week index gives way to one a day, and the Weigh-ins already stored carry over as they are
  it("moves a database with one Weigh-in a week over to one a day, keeping its Weigh-ins", async () => {
    const user = await api.signIn();
    await user.put("/weigh-ins/2026-09-10", { weight: 81, unit: "kg" });
    const { db } = await import("../db");
    const { ensureWeighInIndexes } = await import("../weigh-ins");
    const weighIns = db.collection("weighIns");
    await weighIns.dropIndexes();
    // Other tests' users, with more than one a week, which the old index doesn't take
    await weighIns.deleteMany({ clerkUserId: { $ne: user.id } });
    await weighIns.createIndex({ clerkUserId: 1, week: 1 }, { unique: true });

    await ensureWeighInIndexes();
    await user.put("/weigh-ins/2026-09-15", { weight: 80.5, unit: "kg" });

    expect(await weighInsOf(user)).toEqual([
      { date: "2026-09-10", week: "2026-09-07", kg: 81 },
      { date: "2026-09-15", week: "2026-09-14", kg: 80.5 },
      { date: "2026-09-16", week: "2026-09-14", kg: 80 },
    ]);
  });
});

// Spec #226 stories 5 to 8: waist and body-fat %, optional with any Weigh-in
describe("waist and body fat with a Weigh-in", () => {
  // The server's clock only: Wednesday 16 September 2026, when onboarding weighs in at 80 kg. Test users are in UTC
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-16T12:00:00Z"));
  });
  afterEach(() => void vi.useRealTimers());

  it("keeps a waist in cm with kg and a body-fat %, and reads them back with the Weigh-in", async () => {
    const user = await api.signIn();

    const { statusCode } = await user.put("/weigh-ins/2026-09-15", {
      weight: 80.5,
      unit: "kg",
      waist: 86.5,
      bodyFatPercent: 18.4,
    });

    expect(statusCode).toBe(200);
    expect((await weighInsOf(user))[0]).toEqual({
      date: "2026-09-15",
      week: "2026-09-14",
      kg: 80.5,
      waistCm: 86.5,
      bodyFatPercent: 18.4,
    });
  });

  // Inches with lb, stored as their exact cm: 34 in is 86.36 cm
  it("keeps a waist in inches with lb as its exact cm", async () => {
    const user = await api.signIn();

    await user.put("/weigh-ins/2026-09-15", { weight: 180, unit: "lb", waist: 34 });

    expect((await weighInsOf(user))[0]!.waistCm).toBeCloseTo(86.36, 10);
  });

  // Spec #226 story 8: everything as before without them
  it("keeps a Weigh-in without them as it was", async () => {
    const user = await api.signIn();

    await user.put("/weigh-ins/2026-09-15", { weight: 80.5, unit: "kg" });

    expect((await weighInsOf(user))[0]).toEqual({ date: "2026-09-15", week: "2026-09-14", kg: 80.5 });
  });

  // A second Weigh-in that day replaces the first, so a waist it doesn't have isn't kept from the first
  it("replaces the day's waist and body fat with a second Weigh-in that day", async () => {
    const user = await api.signIn();
    await user.put("/weigh-ins/2026-09-15", { weight: 80.5, unit: "kg", waist: 86, bodyFatPercent: 18 });

    await user.put("/weigh-ins/2026-09-15", { weight: 80.2, unit: "kg", bodyFatPercent: 17.5 });

    expect((await weighInsOf(user))[0]).toEqual({
      date: "2026-09-15",
      week: "2026-09-14",
      kg: 80.2,
      bodyFatPercent: 17.5,
    });
  });

  it("refuses a waist or body fat out of range, with a message", async () => {
    const user = await api.signIn();
    const refused = async (upload: object, message: string) => {
      const { statusCode, body } = await user.put("/weigh-ins/2026-09-15", upload);
      expect(statusCode).toBe(400);
      expect(JSON.stringify(body)).toContain(message);
    };

    await refused({ weight: 80, unit: "kg", waist: 39 }, "Must be 40 cm or more");
    await refused({ weight: 80, unit: "kg", waist: 201 }, "Must be 200 cm or less");
    await refused({ weight: 176, unit: "lb", waist: 15 }, "Must be 16 in or more");
    await refused({ weight: 176, unit: "lb", waist: 79 }, "Must be 78 in or less");
    await refused({ weight: 80, unit: "kg", bodyFatPercent: 2.9 }, "Must be 3% or more");
    await refused({ weight: 80, unit: "kg", bodyFatPercent: 60.1 }, "Must be 60% or less");
    await refused({ weight: 80, unit: "kg", bodyFatPercent: 18.25 }, "To one decimal, such as 18.5");
    expect(await weighInsOf(user)).toEqual([{ date: "2026-09-16", week: "2026-09-14", kg: 80 }]);
  });

  it("keeps each user's waist and body fat to themselves", async () => {
    const user = await api.signIn();
    const other = await api.signIn();

    await user.put("/weigh-ins/2026-09-16", { weight: 80, unit: "kg", waist: 86, bodyFatPercent: 18 });

    expect(await weighInsOf(other)).toEqual([{ date: "2026-09-16", week: "2026-09-14", kg: 80 }]);
  });
});

describe("PUT /weigh-ins/:date", () => {
  // Spec #158 story 17: a forgotten Weigh-in Day still counts for its own week
  it("logs a Weigh-in for any of the last 7 days into that day's week", async () => {
    const user = await api.signIn();
    const timeZone = notSundayTimeZone();
    await user.patch("/user", { timeZone });
    const [localToday, , , , , , sixDaysBefore] = loggableDates(new Date(), timeZone);
    await user.put(`/weigh-ins/${localToday}`, { weight: 82, unit: "kg" });

    const lastWeek = await user.put(`/weigh-ins/${sixDaysBefore}`, { weight: 79, unit: "kg" });

    expect(lastWeek.statusCode).toBe(200);
    // Last week's doesn't replace this week's, which is still the latest
    expect((await userOf(user)).latestWeighIn).toEqual({ date: localToday, kg: 82 });
  });
});

// A calendar date this many days from another
const daysFrom = (date: string, days: number) => {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

describe("refusing a Weigh-in", () => {
  // Spec #158 story 17: today or the 6 days before it, in the user's timezone
  it("refuses a date outside the last 7 days", async () => {
    const user = await api.signIn();

    for (const date of [daysFrom(today(), -7), daysFrom(today(), 1)]) {
      expect((await user.put(`/weigh-ins/${date}`, { weight: 70, unit: "kg" })).statusCode).toBe(400);
    }
    expect((await userOf(user)).latestWeighIn).toEqual({ date: today(), kg: 80 });
  });

  it("refuses a weight outside the profile's range, in the unit it was entered in", async () => {
    const user = await api.signIn();

    expect((await user.put(`/weigh-ins/${today()}`, { weight: 30, unit: "kg" })).statusCode).toBe(400);
    expect((await user.put(`/weigh-ins/${today()}`, { weight: 600, unit: "lb" })).statusCode).toBe(400);
    expect((await user.put(`/weigh-ins/${today()}`, { weight: 80, unit: "stone" })).statusCode).toBe(400);
  });

  it("refuses a Weigh-in before onboarding", async () => {
    const user = await api.signIn({ onboarded: false });

    expect((await user.put(`/weigh-ins/${today()}`, { weight: 80, unit: "kg" })).statusCode).toBe(403);
  });
});

describe("the latest Weigh-in is the body weight", () => {
  // Spec #158 stories 11 and 18: the profile's weight and the Daily Targets follow the latest Weigh-in
  it("keeps the profile's weight and the Daily Targets at the latest Weigh-in", async () => {
    const user = await api.signIn();

    await user.put(`/weigh-ins/${today()}`, { weight: 90, unit: "kg" });

    expect((await userOf(user)).profile.weightKg).toBe(90);
    // 90 kg building muscle, lightly active: BMR 10 × 90 + 6.25 × 180 − 5 × 36 + 5 = 1,850; × 1.375 × 1.1 = 2,798
    // kcal, protein 2.0 g × 90, water 35 ml × 90 = 3,150 rounded to 3,250
    expect((await user.get("/days/today")).body).toMatchObject({
      targets: { kcal: 2800, proteinG: 180, waterMl: 3250 },
    });
  });

  // Spec #158 story 15: what the scale said, in the user's unit
  it("reads 180 lb entered back as 180 lb", async () => {
    const user = await api.signIn();
    await user.patch("/user", { unit: "lb" });

    await user.put(`/weigh-ins/${today()}`, { weight: 180, unit: "lb" });

    const { latestWeighIn, profile } = await userOf(user);
    expect(bodyWeightInUnit(latestWeighIn!.kg, "lb")).toBe(180);
    expect(bodyWeightInUnit(profile.weightKg!, "lb")).toBe(180);
  });

  // Spec #158 story 19: body weight is read only at an Assessment
  it("never moves the Working Levels", async () => {
    const user = await assessedUser(api);
    const before = await workingLevels(user);

    await user.put(`/weigh-ins/${today()}`, { weight: 95, unit: "kg" });

    expect(await workingLevels(user)).toEqual(before);
  });

  // Spec #158: the profile's weight is read-only once onboarded, so there's one place it comes from
  it("refuses a weight sent with the profile once onboarded", async () => {
    const user = await api.signIn();

    expect((await user.patch("/user", { profile: { weightKg: 70 } })).statusCode).toBe(400);
    expect((await userOf(user)).profile.weightKg).toBe(80);
  });

  // Onboarding's save retried after its answer was lost sends the weight again, now that the user is onboarded
  it("takes a retried onboarding save that sends the same weight", async () => {
    const user = await api.signIn();

    const { statusCode } = await user.patch("/user", { profile: { weightKg: 80, daysPerWeek: 4 } });

    expect(statusCode).toBe(200);
    expect((await userOf(user)).profile).toMatchObject({ weightKg: 80, daysPerWeek: 4 });
    expect((await userOf(user)).latestWeighIn).toEqual({ date: today(), kg: 80 });
  });

  it("keeps each user's Weigh-ins to themselves", async () => {
    const user = await api.signIn();
    const other = await api.signIn();

    await user.put(`/weigh-ins/${today()}`, { weight: 70, unit: "kg" });

    expect((await userOf(other)).latestWeighIn).toEqual({ date: today(), kg: 80 });
    expect((await userOf(other)).profile.weightKg).toBe(80);
  });
});

describe("the Weigh-in Day", () => {
  // Spec #158 story 8
  it("is saved and read back with the profile", async () => {
    const user = await api.signIn();

    await user.patch("/user", { profile: { weighInDay: "thursday" } });

    expect((await userOf(user)).profile.weighInDay).toBe("thursday");
    expect((await user.patch("/user", { profile: { weighInDay: "someday" } })).statusCode).toBe(400);
  });
});

describe("migrateWeighIns", () => {
  // Spec #158 story 5: an existing user's stored weight becomes their first Weigh-in, in the week they onboarded
  it("gives a user onboarded before Weigh-ins a first one from their stored weight", async () => {
    const user = await api.signIn();

    await forgetWeighInsAndMigrate(user);

    expect((await userOf(user)).latestWeighIn).toEqual({ date: today(), kg: 80 });
  });

  it("leaves a user's Weigh-ins as they are when they have some", async () => {
    const user = await api.signIn();
    await user.put(`/weigh-ins/${today()}`, { weight: 84, unit: "kg" });

    const { migrateWeighIns } = await import("../weigh-ins");
    await migrateWeighIns();

    expect((await userOf(user)).latestWeighIn).toEqual({ date: today(), kg: 84 });
  });
});

// Removes the user's Weigh-ins, as for a user onboarded before there were any, then runs the migration. Imported here,
// not at the top, as the database client reads MONGODB_URI when it loads
async function forgetWeighInsAndMigrate(user: TestUser) {
  const { db } = await import("../db");
  const { migrateWeighIns } = await import("../weigh-ins");
  await db.collection("weighIns").deleteMany({ clerkUserId: user.id });
  await migrateWeighIns();
}
