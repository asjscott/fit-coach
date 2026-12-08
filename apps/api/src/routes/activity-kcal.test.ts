import { randomUUID } from "node:crypto";
import { dayAfter, dayBefore } from "@fit/engines";
import type { Activity, ActivityChange, Day, Food } from "@fit/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRouteTestApi } from "../test/route-test-api";

// A day's Activity kcal and its calorie target (spec #246 stories 31 to 35, #250, ADR 0012), through /activities and
// GET /days

const api = useRouteTestApi();

type Signed = Awaited<ReturnType<typeof api.signIn>>;

// ONBOARDED_PROFILE is 80 kg and lightly active, building muscle: on the Activity Level its kcal target is 2,650
// (days.test.ts), protein 160 g and fat 64 g
const ON_ESTIMATE = 2650;

// Only Date, so nothing waiting on a timer stops. Noon UTC, the users' timezone
const setNow = (date: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(`${date}T12:00:00Z`);
};
afterEach(() => void vi.useRealTimers());

const TODAY = "2026-11-18";

// An Activity on a date, ended at 10 am UTC that day and logged now
const activity = (date: string, fields: Partial<Activity> = {}): Activity => ({
  id: randomUUID(),
  type: "run",
  minutes: 45,
  effort: "moderate",
  date,
  endedAt: `${date}T10:00:00.000Z`,
  loggedAt: new Date().toISOString(),
  ...fields,
});

const changeOf = ({ type, name, minutes, effort, date, endedAt }: Activity, fields: Partial<ActivityChange>) => ({
  ...{ type, name, minutes, effort, date, endedAt },
  ...fields,
});

const log = async (user: Signed, sent: Activity) => expect((await user.post("/activities", sent)).statusCode).toBe(201);
const dayOf = async (user: Signed, date = "today") => (await user.get(`/days/${date}`)).body as Day;

describe("The day's calorie target with Activities", () => {
  // Story 31: a Moderate run (Compendium 12050, 9.3 METs) of 45 minutes at 80 kg is (9.3 − 1) × 80 × ¾ = 498 kcal, so
  // 249 are added, to the target's 10 kcal: 2,650 + 249 = 2,899
  it("adds half the day's Activity kcal while the targets start from the Activity Level", async () => {
    setNow(TODAY);
    const user = await api.signIn();

    await log(user, activity(TODAY));

    const { targets, kcalForActivities } = await dayOf(user);
    expect(kcalForActivities).toBe(250);
    // The carbs fill the raised kcal, and the default fibre follows it:
    // (2,900 − 640 − 576) ÷ 4 = 421; 2,900 × 40 ÷ 1,000
    expect(targets).toMatchObject({ kcal: 2900, proteinG: 160, fatG: 64, carbsG: 421, fibreG: 116 });
  });

  it("adds each of the day's Activities, and nothing to the days around it", async () => {
    setNow(TODAY);
    const user = await api.signIn();
    const yesterday = dayBefore(TODAY);

    // A Hard 60-minute ride (01017, 9.0 METs): 8 × 80 = 640 kcal; an Easy 30-minute swim (18240, 5.8): 4.8 × 80 × ½ =
    // 192 kcal. Half of 832 is 416
    await log(user, activity(yesterday, { type: "ride", effort: "hard", minutes: 60 }));
    await log(user, activity(yesterday, { type: "swim", effort: "easy", minutes: 30 }));

    expect((await dayOf(user, yesterday)).targets.kcal).toBe(3070);
    expect((await dayOf(user, dayBefore(yesterday))).targets.kcal).toBe(ON_ESTIMATE);
    expect((await dayOf(user)).targets.kcal).toBe(ON_ESTIMATE);
    expect((await dayOf(user)).kcalForActivities).toBe(0);
  });

  // Story 35
  it("changes the target to match when an Activity is edited or deleted", async () => {
    setNow(TODAY);
    const user = await api.signIn();
    const run = activity(TODAY);
    await log(user, run);

    // Hard for an hour (12070, 11.0 METs): 10 × 80 = 800 kcal, half 400
    const hard = { effort: "hard", minutes: 60 } as const;
    expect((await user.put(`/activities/${run.id}`, changeOf(run, hard))).statusCode).toBe(200);
    expect((await dayOf(user)).targets.kcal).toBe(3050);

    // Moved to yesterday
    const moved = changeOf(run, { ...hard, date: dayBefore(TODAY), endedAt: `${dayBefore(TODAY)}T10:00:00.000Z` });
    expect((await user.put(`/activities/${run.id}`, moved)).statusCode).toBe(200);
    expect((await dayOf(user)).targets.kcal).toBe(ON_ESTIMATE);
    expect((await dayOf(user, dayBefore(TODAY))).targets.kcal).toBe(3050);

    expect((await user.delete(`/activities/${run.id}`)).statusCode).toBe(204);
    expect((await dayOf(user, dayBefore(TODAY))).targets.kcal).toBe(ON_ESTIMATE);
  });

  // The kcal are from the latest Weigh-in: at 100 kg the run is 8.3 × 100 × ¾ = 622.5 kcal, half 311
  it("works the kcal out from the latest Weigh-in", async () => {
    setNow(TODAY);
    const user = await api.signIn();
    await log(user, activity(TODAY));

    expect((await user.put(`/weigh-ins/${TODAY}`, { weight: 100, unit: "kg" })).statusCode).toBe(200);

    expect((await dayOf(user)).kcalForActivities).toBe(310);
  });

  // Story 32: once the targets start from Measured TDEE, the user's usual Activities are already in it
  it("adds nothing once the targets start from Measured TDEE", async () => {
    const user = await reachMeasuredTdee();

    await log(user, activity("2026-11-23", { effort: "hard", minutes: 90 }));

    const { targets, kcalForActivities } = await dayOf(user);
    // 2,556 × 1.1 (measured-tdee.test.ts)
    expect(targets.kcal).toBe(2810);
    expect(kcalForActivities).toBe(0);
  });
});

// 200 kcal per 100 g, so 1 g is 2 kcal
const rice: Food = {
  source: "usda",
  id: "rice",
  name: "rice",
  per100g: { kcal: 200, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 },
  servings: [],
};

// As in measured-tdee.test.ts: onboarded Monday 2 November, weighing in at 80 kg each Monday and eating 2,700 kcal
// every day, Measured TDEE is in use from the 4th Weigh-in on Monday 23 November, a starting kcal of 2,556
async function reachMeasuredTdee(): Promise<Signed> {
  setNow("2026-11-02");
  const user = await api.signIn();
  for (let date = "2026-11-02"; date <= "2026-11-23"; date = dayAfter(date)) {
    setNow(date);
    if (new Date(`${date}T12:00:00Z`).getUTCDay() === 1) {
      expect((await user.put(`/weigh-ins/${date}`, { weight: 80, unit: "kg" })).statusCode).toBe(200);
    }
    const food = { meal: "lunch", food: rice, portion: { grams: 1350 } };
    expect((await user.post(`/days/${date}/food-entries`, food)).statusCode).toBe(201);
  }
  expect((await dayOf(user)).targets.kcal).toBe(2810);
  return user;
}
