import { randomUUID } from "node:crypto";
import { type Activity, type ActivityChange, MUSCLE_GROUPS, type PlannedWorkout, type WeekSummary } from "@fit/shared";
import { daysFrom, localDateOf } from "@fit/engines";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localDate } from "../test/dates";
import { type TestUser, useRouteTestApi } from "../test/route-test-api";
import { assessedUser, currentPlan } from "../test/uploads";
import { hoursAgo } from "../test/workouts";

const api = useRouteTestApi();

// An Activity logged now that ended this many hours ago, on that day in UTC (the test users' timezone)
const activity = (endedHoursAgo: number, fields: Partial<Activity> = {}): Activity => {
  const endedAt = hoursAgo(endedHoursAgo);
  return {
    id: randomUUID(),
    type: "run",
    minutes: 45,
    effort: "moderate",
    date: endedAt.slice(0, 10),
    endedAt,
    loggedAt: new Date().toISOString(),
    ...fields,
  };
};

// The edit PUT sends: the Activity as logged, less its id and loggedAt, with these fields changed
const changeOf = ({ type, name, minutes, effort, date, endedAt }: Activity, fields: Partial<ActivityChange>) => ({
  ...{ type, name, minutes, effort, date, endedAt },
  ...fields,
});

// Spec #246 stories 1 to 9, #247: an Activity logged on Today, kept on the server like History (ADR 0001, ADR 0012)
describe("POST /activities", () => {
  // Story 9: a Pending Activity is retried until it uploads, so the phone-generated id makes the upload idempotent
  it("stores an Activity once however often it's uploaded: 201, then 200 with the stored Activity", async () => {
    const user = await api.signIn();
    const run = activity(2);

    const first = await user.post("/activities", run);
    const retry = await user.post("/activities", run);

    expect(first.statusCode).toBe(201);
    expect(first.body).toEqual(run);
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect((await user.get("/activities")).body).toEqual([run]);
  });

  // Story 3: a sport or other Activity is named
  it("refuses a sport or other Activity without a name (400), and keeps the name of one with it", async () => {
    const user = await api.signIn();

    expect((await user.post("/activities", activity(2, { type: "sport" }))).statusCode).toBe(400);
    const football = activity(2, { type: "sport", name: "Football" });
    expect((await user.post("/activities", football)).body).toEqual(football);
  });

  // Story 6, "as for Workouts": today or one of the 6 days before, counted back from when it was logged, so a Pending
  // Activity uploading days later is still taken
  it("refuses a day outside the loggable days (400)", async () => {
    const user = await api.signIn();
    const eightDaysAgo = activity(8 * 24);

    const { statusCode } = await user.post("/activities", eightDaysAgo);

    expect(statusCode).toBe(400);
    expect((await user.get("/activities")).body).toEqual([]);
  });

  it("takes a Pending Activity uploading more than 7 days after it was logged", async () => {
    const user = await api.signIn();
    const late = activity(9 * 24, { loggedAt: hoursAgo(9 * 24 - 1) });

    expect((await user.post("/activities", late)).statusCode).toBe(201);
  });

  // Story 7: the end time can be changed, but not past when it was logged
  it("refuses an end after it was logged (400)", async () => {
    const user = await api.signIn();
    const future = activity(-2);
    future.date = localDate("UTC");

    expect((await user.post("/activities", future)).statusCode).toBe(400);
  });

  // The Rest Day and Fatigue read an Activity's end, its kcal and Conditioning Minutes its date, so they must agree
  it("refuses an end that isn't on its day in the user's timezone (400)", async () => {
    const user = await api.signIn();
    const timeZone = "Pacific/Kiritimati";
    await user.patch("/user", { timeZone });
    // Ended 2 hours ago: on its date in Kiritimati (UTC+14), and not on the day before there
    const right = activity(2);
    right.date = localDateOf(new Date(right.endedAt), timeZone);
    const dayBefore = { ...activity(2), date: daysFrom(right.date, -1) };

    expect((await user.post("/activities", dayBefore)).statusCode).toBe(400);
    expect((await user.post("/activities", right)).statusCode).toBe(201);
    expect((await user.put(`/activities/${right.id}`, changeOf(right, { date: dayBefore.date }))).statusCode).toBe(400);
    expect((await user.get("/activities")).body).toEqual([right]);
  });

  it("is refused before onboarding (403)", async () => {
    const user = await api.signIn({ onboarded: false });

    expect((await user.post("/activities", activity(2))).statusCode).toBe(403);
  });
});

// Stories 10 and 11
describe("PUT /activities/:id and DELETE /activities/:id", () => {
  it("edits an Activity's type, name, minutes, Effort, day and end time", async () => {
    const user = await api.signIn();
    const run = activity(30);
    await user.post("/activities", run);
    const endedAt = hoursAgo(3);
    const edited = changeOf(run, {
      type: "other",
      name: "Yoga",
      minutes: 60,
      effort: "easy",
      date: endedAt.slice(0, 10),
      endedAt,
    });

    const { statusCode, body } = await user.put(`/activities/${run.id}`, edited);

    expect(statusCode).toBe(200);
    expect(body).toEqual({ ...edited, id: run.id, loggedAt: run.loggedAt });
    expect((await user.get("/activities")).body).toEqual([body]);
  });

  it("drops the name when an edit makes it a type that isn't named", async () => {
    const user = await api.signIn();
    const yoga = activity(2, { type: "other", name: "Yoga" });
    await user.post("/activities", yoga);

    const { body } = await user.put(`/activities/${yoga.id}`, changeOf(yoga, { type: "ride" }));

    expect(body).not.toHaveProperty("name");
  });

  it("refuses an edit to a day outside the loggable days, or an end in the future (400)", async () => {
    const user = await api.signIn();
    const run = activity(2);
    await user.post("/activities", run);
    const longAgo = hoursAgo(8 * 24);

    expect(
      (await user.put(`/activities/${run.id}`, changeOf(run, { date: longAgo.slice(0, 10), endedAt: longAgo })))
        .statusCode,
    ).toBe(400);
    expect((await user.put(`/activities/${run.id}`, changeOf(run, { endedAt: hoursAgo(-2) }))).statusCode).toBe(400);
    expect((await user.get("/activities")).body).toEqual([run]);
  });

  it("deletes an Activity (204), and answers 404 for one that isn't the user's", async () => {
    const user = await api.signIn();
    const other = await api.signIn();
    const run = activity(2);
    await user.post("/activities", run);

    expect((await other.delete(`/activities/${run.id}`)).statusCode).toBe(404);
    expect((await other.put(`/activities/${run.id}`, changeOf(run, { minutes: 5 }))).statusCode).toBe(404);
    expect((await user.delete(`/activities/${run.id}`)).statusCode).toBe(204);
    expect((await user.get("/activities")).body).toEqual([]);
    expect((await user.delete(`/activities/${run.id}`)).statusCode).toBe(404);
  });
});

// Story 39: History merges Activities with Workouts, so they page the same way
describe("GET /activities", () => {
  it("pages newest first by end time, as GET /workouts does: before and beforeId", async () => {
    const user = await api.signIn();
    const logged = [activity(1), activity(5), activity(30), activity(50)];
    for (const each of logged) await user.post("/activities", each);

    const first = (await user.get("/activities?limit=2")).body as Activity[];
    const last = first.at(-1)!;
    const second = (await user.get(`/activities?limit=2&before=${last.endedAt}&beforeId=${last.id}`))
      .body as Activity[];

    expect(first.map(({ id }) => id)).toEqual([logged[0]!.id, logged[1]!.id]);
    expect(second.map(({ id }) => id)).toEqual([logged[2]!.id, logged[3]!.id]);
  });

  it("breaks a tie in end time by id, so no Activity is skipped between pages", async () => {
    const user = await api.signIn();
    const endedAt = hoursAgo(2);
    const both = [activity(2, { endedAt }), activity(2, { endedAt })];
    for (const each of both) await user.post("/activities", each);
    const [newer, older] = [...both].sort((a, b) => b.id.localeCompare(a.id));

    const first = (await user.get("/activities?limit=1")).body as Activity[];
    const second = (await user.get(`/activities?limit=1&before=${endedAt}&beforeId=${newer!.id}`)).body;

    expect(first).toEqual([newer]);
    expect(second).toEqual([older]);
  });

  it("shows only the user's own Activities", async () => {
    const user = await api.signIn();
    const other = await api.signIn();
    await user.post("/activities", activity(2));

    expect((await other.get("/activities")).body).toEqual([]);
  });
});

// Spec #246 stories 19 to 26, #248, ADR 0012: an Activity adds Fatigue to the Muscles its type works, fading over 48
// hours from its end, so it holds back the next morning's Exercises. Each Activity ends at 6 pm on a Wednesday in UTC,
// the test users' timezone, is logged at 7 pm, and the plan is read at 8 am on Thursday, when the new day rebuilds it
describe("an Activity in the plan", () => {
  const LOGGED = "2026-11-04T19:00:00Z";
  const NEXT_MORNING = "2026-11-05T08:00:00Z";
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(LOGGED), shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // A rested user who logs an Activity that ended an hour ago, at 6 pm
  async function loggedActivity(fields: Partial<Activity>) {
    const user = await assessedUser(api);
    const logged = activity(1, fields);
    expect((await user.post("/activities", logged)).statusCode).toBe(201);
    return { user, logged };
  }

  async function nextMorning(user: TestUser) {
    vi.setSystemTime(new Date(NEXT_MORNING));
    return currentPlan(user);
  }

  const recovering = (muscle: string) =>
    expect.objectContaining({ code: "recovering", muscles: expect.arrayContaining([muscle]) });

  it.each([
    ["a Hard 45-minute run", { type: "run", minutes: 45, effort: "hard" }],
    ["a Moderate 90-minute run", { type: "run", minutes: 90, effort: "moderate" }],
    ["a Hard 75-minute ride", { type: "ride", minutes: 75, effort: "hard" }],
  ] as const)("holds back the legs the morning after %s", async (_, fields) => {
    const { user } = await loggedActivity(fields);

    expect((await nextMorning(user)).reasons).toContainEqual(recovering("quads"));
  });

  // FA3: Today says to rest all day after a hard Activity, so the holds last the whole day too
  it("still holds back the legs that afternoon", async () => {
    const { user } = await loggedActivity({ type: "run", minutes: 45, effort: "hard" });
    await nextMorning(user);
    vi.setSystemTime(new Date("2026-11-05T16:00:00Z"));
    // Logging yoga rebuilds the plan, adding no Fatigue of its own
    expect((await user.post("/activities", activity(1, { type: "other", name: "Yoga" }))).statusCode).toBe(201);

    expect((await currentPlan(user)).reasons).toContainEqual(recovering("quads"));
  });

  // Story 21: light Activities don't take over the plan
  it.each([
    ["a Moderate 45-minute run", { type: "run", minutes: 45, effort: "moderate" }],
    ["an Easy 60-minute ride", { type: "ride", minutes: 60, effort: "easy" }],
  ] as const)("doesn't hold back the legs the morning after %s", async (_, fields) => {
    const { user } = await loggedActivity(fields);

    expect((await nextMorning(user)).reasons).not.toContainEqual(expect.objectContaining({ code: "recovering" }));
  });

  // Story 23: "other" could be anything, so it holds nothing back by guesswork
  it('holds nothing back after an "other" Activity, however long and hard', async () => {
    const { user } = await loggedActivity({ type: "other", name: "Rowing", minutes: 120, effort: "hard" });

    expect((await nextMorning(user)).reasons).not.toContainEqual(expect.objectContaining({ code: "recovering" }));
  });

  // Story 22
  it("holds back pulling the morning after a Hard hour's swim", async () => {
    const { user } = await loggedActivity({ type: "swim", minutes: 60, effort: "hard" });

    expect((await nextMorning(user)).reasons).toContainEqual(recovering("lats"));
  });

  // Story 25: the recovering reason names the Muscles the Activity tired, leg Muscles for a run, from the day it ended
  it("names the Muscles the run tired, recovering from the day it ended", async () => {
    const { user } = await loggedActivity({ type: "run", minutes: 90, effort: "hard" });

    const [reason] = (await nextMorning(user)).reasons ?? [];

    expect(reason).toEqual({ code: "recovering", muscles: expect.arrayContaining(["quads"]), lastSetOn: "2026-11-04" });
    expect(MUSCLE_GROUPS.legs).toEqual(expect.arrayContaining(reason?.code === "recovering" ? reason.muscles : []));
  });

  // Story 11: deleting the run gives the legs back, as though it was never logged
  it("gives the legs back when the run is deleted", async () => {
    const { user, logged } = await loggedActivity({ type: "run", minutes: 45, effort: "hard" });
    const never = await assessedUser(api);

    expect((await user.delete(`/activities/${logged.id}`)).statusCode).toBe(204);

    expect(planOf(await nextMorning(user))).toEqual(planOf(await currentPlan(never)));
  });

  // Story 26: an Activity credits no Sets, so once its Fatigue has faded the plan is the one without it, and the Week
  // Summary's Weekly Budget row is unchanged
  it("credits no Sets to the Week Ledger or the Weekly Budget", async () => {
    const { user } = await loggedActivity({ type: "run", minutes: 90, effort: "hard" });
    const never = await assessedUser(api);
    vi.setSystemTime(new Date("2026-11-07T08:00:00Z"));

    expect(planOf(await currentPlan(user))).toEqual(planOf(await currentPlan(never)));
    const weeklyBudget = async (each: TestUser) =>
      ((await each.get("/week-summaries/2026-11-02")).body as WeekSummary).weeklyBudget;
    expect(await weeklyBudget(user)).toEqual(await weeklyBudget(never));
  });
});

// What a Planned Workout plans, less what differs between users: its id and when it was built
const planOf = (plan: PlannedWorkout) => ({ ...plan, id: undefined, createdAt: undefined });
