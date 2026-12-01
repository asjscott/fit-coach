import type { StrengthExercises, StrengthGraph, Workout } from "@fit/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TestUser } from "../test/route-test-api";
import { useRouteTestApi } from "../test/route-test-api";
import { at, currentPlan, upload } from "../test/uploads";
import { assessmentPair, held, lifted, repsDone, workout } from "../test/workouts";

const api = useRouteTestApi();

const graphOf = async (user: TestUser, slug: string) => {
  const response = await user.get(`/progress/strength/${slug}`);
  expect(response.statusCode).toBe(200);
  return response.body as StrengthGraph;
};

const closeTo = (value: number) => expect.closeTo(value, 2);

const exercisesOf = async (user: TestUser) =>
  ((await user.get("/progress/strength")).body as StrengthExercises).exercises;

// Each point as the Workout it's from and its value
const valuesOf = (graph: StrengthGraph) => graph.points.map(({ workoutId, value }) => [workoutId, value]);

const setOf = (workout: Workout, exercise = 0, set = 0) => workout.workoutExercises[exercise]!.sets[set];

afterEach(() => {
  vi.useRealTimers();
});

// The strength graph's points (spec #214 stories 42 to 48 and 57, ticket #219): one per Workout, its best Set by the
// Exercise's PR rule
describe("GET /progress/strength/:slug points", () => {
  // Story 43: a weighted Exercise's best estimated 1RM (Epley), from Sets of 12 reps or fewer
  it("plots a weighted Exercise's best estimated 1RM from each Workout, oldest first", async () => {
    const user = await api.signIn();
    const first = workout(50, [{ slug: "goblet-squat", sets: [lifted(14, 10), lifted(16, 4)] }]);
    const second = workout(26, [{ slug: "goblet-squat", sets: [lifted(16, 10), lifted(20, 15)] }]);
    await user.post("/workouts", second);
    await user.post("/workouts", first);

    const graph = await graphOf(user, "goblet-squat");

    expect(graph.measure).toBe("e1rm");
    expect(graph.points).toEqual([
      { workoutId: first.id, date: first.startedAt, set: first.workoutExercises[0]!.sets[0], value: closeTo(18.67) },
      { workoutId: second.id, date: second.startedAt, set: second.workoutExercises[0]!.sets[0], value: closeTo(21.33) },
    ]);
  });

  // Story 44: a bodyweight or timed variant's most reps or seconds
  it("plots the most reps of a bodyweight Exercise and the most seconds of a timed one", async () => {
    const user = await api.signIn();
    const done = workout(26, [
      { slug: "push-up", sets: [repsDone(12), repsDone(15), repsDone(10)] },
      { slug: "plank", sets: [held(45), held(60)] },
    ]);
    await user.post("/workouts", done);

    const pushUps = await graphOf(user, "push-up");
    const plank = await graphOf(user, "plank");

    expect(pushUps.measure).toBe("reps");
    expect(pushUps.points).toEqual([{ workoutId: done.id, date: done.startedAt, set: setOf(done, 0, 1), value: 15 }]);
    expect(plank.measure).toBe("seconds");
    expect(plank.points).toEqual([{ workoutId: done.id, date: done.startedAt, set: setOf(done, 1, 1), value: 60 }]);
  });

  // Story 45: a weighted Ballistic Exercise's heaviest load for 8 reps, and no point from a Workout without one
  it("plots a weighted Ballistic Exercise's heaviest load for 8 reps", async () => {
    const user = await api.signIn();
    const short = workout(74, [{ slug: "kettlebell-swing", sets: [lifted(24, 6)] }]);
    const swings = workout(50, [{ slug: "kettlebell-swing", sets: [lifted(16, 10), lifted(20, 8), lifted(24, 6)] }]);
    for (const done of [short, swings]) await user.post("/workouts", done);

    const graph = await graphOf(user, "kettlebell-swing");

    expect(graph.measure).toBe("load");
    expect(graph.points).toEqual([
      { workoutId: swings.id, date: swings.startedAt, set: setOf(swings, 0, 1), value: 20 },
    ]);
  });

  // Story 47: the graph and the PRs measure alike, so a PR's Workout is above every point before it
  it("puts a PR's Workout above every point before it", async () => {
    const user = await api.signIn();
    const sets = [[lifted(14, 10)], [lifted(16, 8)], [lifted(12, 12)], [lifted(16, 10), lifted(18, 3)]];
    const uploads = sets.map((done, i) => workout(100 - i * 24, [{ slug: "goblet-squat", sets: done }]));
    const prs: Workout["prs"][] = [];
    for (const done of uploads) prs.push(((await user.post("/workouts", done)).body as Workout).prs);

    const values = (await graphOf(user, "goblet-squat")).points.map(({ value }) => value);

    expect(prs.map((found) => found!.length > 0)).toEqual([false, true, false, true]);
    values.forEach((value, i) => {
      if (prs[i]!.length) expect(value).toBeGreaterThan(Math.max(...values.slice(0, i)));
    });
  });

  // Stories 48 and 57: Assessment, Manual and past Workouts are Workouts like any other
  it("counts Assessment, Manual and past Workouts", async () => {
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    await user.post("/workouts", a);
    await user.post("/workouts", b);
    // Done three days ago and logged now, with no Planned Workout
    const past = { ...workout(72, [{ slug: "one-arm-dumbbell-row", sets: [lifted(18, 6)] }]) };
    past.workoutExercises[0]!.sets = [{ ...setOf(past)!, loggedAt: new Date().toISOString() }];
    const manual = workout(2, [{ slug: "one-arm-dumbbell-row", sets: [lifted(16, 10)] }]);
    expect((await user.post("/workouts", past)).statusCode).toBe(201);
    await user.post("/workouts", manual);

    // Epley: 18 × 6 three days ago, 16 × 5 in the Assessment since, 16 × 10 today
    expect(valuesOf(await graphOf(user, "one-arm-dumbbell-row"))).toEqual([
      [past.id, closeTo(21.6)],
      [b.id, closeTo(18.67)],
      [manual.id, closeTo(21.33)],
    ]);
  });

  // Story 46
  it("has no graph for a carry or an Exercise the library doesn't know", async () => {
    const user = await api.signIn();
    await user.post("/workouts", workout(2, [{ slug: "farmers-carry", sets: [lifted(20, 40)] }]));

    expect((await user.get("/progress/strength/farmers-carry")).statusCode).toBe(404);
    expect((await user.get("/progress/strength/no-such-exercise")).statusCode).toBe(404);
  });

  // Story 41's rule, for the graph: users never mix
  it("keeps each user's Workouts apart", async () => {
    const user = await api.signIn();
    const other = await api.signIn();
    await other.post("/workouts", workout(2, [{ slug: "goblet-squat", sets: [lifted(20, 8)] }]));

    expect((await graphOf(user, "goblet-squat")).points).toEqual([]);
    expect(await exercisesOf(user)).toEqual([]);
  });
});

// The picker (stories 49 to 51)
describe("GET /progress/strength", () => {
  it("lists the Exercises with Sets, most recently done first, without carries or Recovery Exercises", async () => {
    const user = await api.signIn();
    const older = workout(50, [
      { slug: "goblet-squat", sets: [lifted(14, 10)] },
      { slug: "farmers-carry", sets: [lifted(20, 40)] },
    ]);
    const newer = workout(26, [{ slug: "plank", sets: [held(45)] }]);
    const newest = workout(2, [{ slug: "push-up", sets: [repsDone(10)] }]);
    for (const done of [newest, older, newer]) await user.post("/workouts", done);

    expect(await exercisesOf(user)).toEqual([
      { slug: "push-up", lastDone: newest.startedAt, movedUpFrom: null },
      { slug: "plank", lastDone: newer.startedAt, movedUpFrom: null },
      { slug: "goblet-squat", lastDone: older.startedAt, movedUpFrom: null },
    ]);
  });

  // Story 51: each variant its own graph, the harder one saying when it moved up
  it("keeps ladder variants apart, the harder one moved up from the easier on its first Workout", async () => {
    const user = await api.signIn();
    const easy = workout(100, [{ slug: "push-up", sets: [repsDone(15), repsDone(15)] }]);
    const firstHarder = workout(50, [{ slug: "decline-push-up", sets: [repsDone(6)] }]);
    const harder = workout(2, [{ slug: "decline-push-up", sets: [repsDone(8)] }]);
    for (const done of [easy, firstHarder, harder]) await user.post("/workouts", done);

    expect(await exercisesOf(user)).toEqual([
      {
        slug: "decline-push-up",
        lastDone: harder.startedAt,
        movedUpFrom: { slug: "push-up", date: firstHarder.startedAt },
      },
      { slug: "push-up", lastDone: easy.startedAt, movedUpFrom: null },
    ]);
    expect(valuesOf(await graphOf(user, "push-up"))).toEqual([[easy.id, 15]]);
    expect(valuesOf(await graphOf(user, "decline-push-up"))).toEqual([
      [firstHarder.id, 6],
      [harder.id, 8],
    ]);
  });

  // The floor press lists push-ups as easier, but push-ups move up to decline push-ups, not to it
  it("links only the easier variant whose harder one this is", async () => {
    const user = await api.signIn();
    await user.post("/workouts", workout(50, [{ slug: "push-up", sets: [repsDone(15)] }]));
    await user.post("/workouts", workout(2, [{ slug: "dumbbell-floor-press", sets: [lifted(12, 10)] }]));

    expect((await exercisesOf(user)).map(({ movedUpFrom }) => movedUpFrom)).toEqual([null, null]);
  });

  it("links no easier variant the user only did after the harder one", async () => {
    const user = await api.signIn();
    await user.post("/workouts", workout(50, [{ slug: "decline-push-up", sets: [repsDone(6)] }]));
    await user.post("/workouts", workout(2, [{ slug: "push-up", sets: [repsDone(20)] }]));

    expect((await exercisesOf(user)).map(({ movedUpFrom }) => movedUpFrom)).toEqual([null, null]);
  });
});

// The Working Level line (stories 55, 56 and 69), from the log #215 keeps. The harness's dumbbells-at-home user in UTC,
// assessed on Wednesday 11 November 2026, so their deload week is the week of Monday 7 December. The Assessment seeds
// the one-arm row at 14 kg × 8, drawn as its estimated 1RM
describe("GET /progress/strength/:slug Working Level line", () => {
  const ROW = "one-arm-dumbbell-row";
  const setClock = (iso: string) => vi.setSystemTime(new Date(iso));

  it("steps at each logged move, dips for the deload week and comes back up after it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock("2026-11-11T15:00:00Z");
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    await upload(user, a);
    await upload(user, b);
    setClock("2026-11-18T15:00:00Z");
    const row = at(3, [{ slug: ROW, sets: [lifted(14, 8), lifted(14, 8)] }]);
    await upload(user, row);
    setClock("2026-12-09T15:00:00Z");
    await currentPlan(user);

    expect((await graphOf(user, ROW)).workingLevel).toEqual([
      // 14 × 8 from the Assessment, 14 × 9 after the row, 12 × 9 in the deload week, then 14 × 9 again
      { date: b.startedAt, value: closeTo(17.73) },
      { date: row.startedAt, value: closeTo(18.2) },
      { date: "2026-12-07T00:00:00.000Z", value: closeTo(15.6) },
      { date: "2026-12-14T00:00:00.000Z", value: closeTo(18.2) },
    ]);
  });

  // Story 56: no back-fill, so an Exercise no move was logged for has no line
  it("has no line for an Exercise without logged moves", async () => {
    const user = await api.signIn();
    await user.post("/workouts", workout(2, [{ slug: "goblet-squat", sets: [lifted(14, 10)] }]));

    expect((await graphOf(user, "goblet-squat")).workingLevel).toEqual([]);
  });
});
