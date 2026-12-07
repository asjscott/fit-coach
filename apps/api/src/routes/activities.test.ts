import { randomUUID } from "node:crypto";
import type { Activity, ActivityChange } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { localDate } from "../test/dates";
import { useRouteTestApi } from "../test/route-test-api";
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

  // Story 12: each create, edit and delete rebuilds the Planned Workout. Nothing in the plan reads Activities yet
  // (#248 adds their Fatigue), so the rebuild gives the same plan and no route shows it happened: here the plan only
  // keeps answering. #248's behaviour targets pin what it does
  it("leaves the user a Planned Workout through create, edit and delete", async () => {
    const user = await api.signIn();
    const run = activity(2);
    const before = (await user.post("/planned-workouts/current")).body;

    await user.post("/activities", run);
    await user.put(`/activities/${run.id}`, changeOf(run, { effort: "hard" }));
    await user.delete(`/activities/${run.id}`);

    expect((await user.post("/planned-workouts/current")).body).toEqual(before);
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
