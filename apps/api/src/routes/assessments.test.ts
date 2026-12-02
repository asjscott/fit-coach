import { randomUUID } from "node:crypto";
import type { LatestAssessment, PlannedWorkout, Workout } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestUser, useRouteTestApi } from "../test/route-test-api";
import { at, upload } from "../test/uploads";
import { assessmentPair, assessmentWorkout, held, lifted, repsDone, workout } from "../test/workouts";

const api = useRouteTestApi();

// The first Assessment is in the week of Monday 9 November 2026, so its deload week is that of Monday 7 December
const ASSESSED = "2026-11-11T15:00:00Z";
const WEEK_2 = "2026-11-18T15:00:00Z";
const DELOAD_WEEK = "2026-12-09T15:00:00Z";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(ASSESSED), shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("pairing Assessment Workouts (#185)", () => {
  it("stores the A and B in the order they started, and when the B did, whichever uploads first", async () => {
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    await upload(user, b);
    expect(await latestAssessment(user)).toBeNull();
    await upload(user, a);

    expect((await latestAssessment(user))?.assessment).toMatchObject({
      workoutIds: [a.id, b.id],
      lastStartedAt: b.startedAt,
    });
  });

  it("makes one Assessment however many uploads race to complete the pair", async () => {
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    const racing = await Promise.all([a, b, b, a, b].map((finished) => user.post("/workouts", finished)));
    expect(racing.every(({ statusCode }) => statusCode === 200 || statusCode === 201)).toBe(true);
    const first = await latestAssessment(user);
    expect(first?.assessment.workoutIds).toEqual([a.id, b.id]);

    for (const finished of [a, b]) expect((await user.post("/workouts", finished)).statusCode).toBe(200);

    expect(await latestAssessment(user)).toEqual(first);
  });
});

describe("the single Assessment Workout (#186)", () => {
  it("stores its Assessment and Working Levels once, however many uploads race and retry", async () => {
    const user = await api.signIn();
    const single = assessmentWorkout();
    const racing = await Promise.all([single, single, single].map((finished) => user.post("/workouts", finished)));
    expect(racing.every(({ statusCode }) => statusCode === 200 || statusCode === 201)).toBe(true);
    const first = await latestAssessment(user);
    expect(first?.assessment).toMatchObject({ workoutIds: [single.id], lastStartedAt: single.startedAt });
    expect(Object.values(first!.assessment.patterns).map(({ estimated }) => estimated)).toEqual(Array(5).fill(false));
    // 14 kg × 5 at RPE 9 seeds 12 kg × 8
    expect(levelOf(first, "goblet-squat")).toMatchObject({ kg: 12, reps: 8, movedBy: { workoutId: single.id } });

    expect((await user.post("/workouts", single)).statusCode).toBe(200);

    expect(await latestAssessment(user)).toEqual(first);
    expect((await user.post("/planned-workouts/current")).body).not.toBeNull();
  });

  it("estimates a Pattern it didn't test", async () => {
    const user = await api.signIn();
    const single = assessmentWorkout();
    single.workoutExercises = single.workoutExercises.filter(({ slug }) => slug !== "dumbbell-floor-press");
    await upload(user, single);

    expect((await latestAssessment(user))?.assessment.patterns).toMatchObject({
      squat: { estimated: false },
      push: { estimated: true },
    });
  });

  // Spec #176 stories 7 and 8
  it("gives a result from the plank alone", async () => {
    const user = await api.signIn();
    const plankOnly = workout(26, [{ slug: "plank", sets: [held(75)] }], { assessment: "single" });
    await upload(user, plankOnly);

    const latest = await latestAssessment(user);
    expect(latest?.assessment).toMatchObject({
      workoutIds: [plankOnly.id],
      patterns: { core: { referenceStrength: 75, estimated: false }, squat: { estimated: true } },
    });
    expect(latest?.workingLevels.length).toBeGreaterThan(0);
  });

  it("sets pull's Reference Strength from an inverted row swapped in for the pull-up", async () => {
    const user = await api.signIn();
    const rows = { slug: "inverted-row", sets: [repsDone(12)] };
    await upload(user, workout(26, [rows], { assessment: "single" }));

    expect((await latestAssessment(user))?.assessment.patterns.pull).toMatchObject({
      slug: "inverted-row",
      estimated: false,
    });
  });

  it("keeps one that measured nothing in History, makes no Assessment, and takes the next one", async () => {
    const user = await api.signIn();
    const light = { slug: "goblet-squat", sets: [lifted(10, 5, 7)] };
    const nothing = workout(30, [light], { assessment: "single" });
    await upload(user, nothing);
    expect((await user.post("/workouts", nothing)).statusCode).toBe(200);
    expect(await latestAssessment(user)).toBeNull();
    expect(((await user.get("/workouts")).body as Workout[]).map(({ id }) => id)).toEqual([nothing.id]);

    const single = assessmentWorkout();
    await upload(user, single);
    expect((await latestAssessment(user))?.assessment.workoutIds).toEqual([single.id]);
  });

  it("leaves the last Assessment and its Working Levels when a retake measured nothing", async () => {
    const user = await api.signIn();
    await upload(user, assessmentWorkout());
    const before = await latestAssessment(user);
    await upload(user, workout(3, [{ slug: "goblet-squat", sets: [lifted(10, 5, 7)] }], { assessment: "single" }));
    expect(await latestAssessment(user)).toEqual(before);
  });

  it("leaves an A with no B in History", async () => {
    const user = await api.signIn();
    const [a] = assessmentPair();
    await upload(user, a);
    const single = assessmentWorkout();
    await upload(user, single);

    expect((await latestAssessment(user))?.assessment.workoutIds).toEqual([single.id]);
    const history = (await user.get("/workouts")).body as Workout[];
    expect(history.map(({ id, assessment }) => [id, assessment])).toEqual([
      [single.id, "single"],
      [a.id, "A"],
    ]);
  });

  it("keeps the progress of the Block before the retake started, though not of weeks before that", async () => {
    const user = await api.signIn();
    await upload(user, assessmentWorkout());
    vi.setSystemTime(new Date(WEEK_2));
    const slug = "dumbbell-lateral-raise";
    const seeded = levelOf(await latestAssessment(user), slug);
    if (seeded?.unit !== "kg") throw new Error("The lateral raise has no load");
    await upload(user, at(3, [{ slug, sets: [lifted(seeded.kg, seeded.reps), lifted(seeded.kg, seeded.reps)] }]));
    const progressed = levelOf(await latestAssessment(user), slug);
    expect(progressed).toMatchObject({ reps: seeded.reps + 1 });

    vi.setSystemTime(new Date(DELOAD_WEEK));
    const retake = assessmentWorkout(3);
    await upload(user, retake);
    const retaken = await latestAssessment(user);
    expect(retaken?.assessment.workoutIds).toEqual([retake.id]);
    expect(levelOf(retaken, slug)).toEqual(progressed);
    expect(levelOf(retaken, "goblet-squat")).toMatchObject({ movedBy: { workoutId: retake.id } });

    // Five weeks on, the raise was last trained before the weeks this retake looks back over
    vi.setSystemTime(new Date("2027-01-13T15:00:00Z"));
    const later = assessmentWorkout(3);
    await upload(user, later);
    expect(levelOf(await latestAssessment(user), slug)).toMatchObject({ movedBy: { workoutId: later.id } });
  });
});

// #218: the Assessment Workout's detail in History, and later a graph marker, opens that Assessment's results
describe("an Assessment's results by id, or by one of its Workouts (#218)", () => {
  it("opens an older Assessment, its Working Levels being only the latest's", async () => {
    const user = await api.signIn();
    const first = assessmentWorkout(30);
    await upload(user, first);
    const older = (await latestAssessment(user))!.assessment;
    await upload(user, assessmentWorkout(3));
    const latest = await latestAssessment(user);

    expect((await user.get(`/assessments/${older.id}`)).body).toEqual({ assessment: older, workingLevels: [] });
    expect((await user.get(`/assessments/by-workout/${first.id}`)).body).toEqual({
      assessment: older,
      workingLevels: [],
    });
    expect((await user.get(`/assessments/${latest!.assessment.id}`)).body).toEqual(latest);
  });

  it("opens an old pair's Assessment by either Workout", async () => {
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    await upload(user, a);
    await upload(user, b);
    const latest = await latestAssessment(user);
    expect((await user.get(`/assessments/by-workout/${a.id}`)).body).toEqual(latest);
    expect((await user.get(`/assessments/by-workout/${b.id}`)).body).toEqual(latest);
  });

  it("finds none for a Workout that made none, an unknown id, or another user's", async () => {
    const user = await api.signIn();
    const nothing = workout(30, [{ slug: "goblet-squat", sets: [lifted(10, 5, 7)] }], { assessment: "single" });
    await upload(user, nothing);
    expect((await user.get(`/assessments/by-workout/${nothing.id}`)).statusCode).toBe(404);
    expect((await user.get(`/assessments/${randomUUID()}`)).statusCode).toBe(404);

    const single = assessmentWorkout();
    await upload(user, single);
    const { id } = (await latestAssessment(user))!.assessment;
    const someoneElse = await api.signIn();
    expect((await someoneElse.get(`/assessments/${id}`)).statusCode).toBe(404);
    expect((await someoneElse.get(`/assessments/by-workout/${single.id}`)).statusCode).toBe(404);
  });
});

describe("migrating Assessments stored before #185", () => {
  it("keeps the results, Working Levels and plan, however often it runs, and takes no Workout twice", async () => {
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    await upload(user, a);
    await upload(user, b);
    vi.setSystemTime(new Date(DELOAD_WEEK));
    const [a2, b2] = assessmentPair();
    await upload(user, a2);
    await upload(user, b2);
    const latest = await latestAssessment(user);
    expect(latest?.assessment.workoutIds).toEqual([a2.id, b2.id]);
    const plan = (await user.post("/planned-workouts/current")).body as PlannedWorkout;

    await storeAsBefore185();
    for (let run = 1; run <= 2; run++) {
      await startUp();
      expect(await latestAssessment(user)).toEqual(latest);
      expect((await user.post("/planned-workouts/current")).body).toEqual(plan);
    }

    for (const finished of [a, b, a2, b2]) expect((await user.post("/workouts", finished)).statusCode).toBe(200);
    expect(await latestAssessment(user)).toEqual(latest);
  });

  it("still gives the deload week, and a retake that keeps the Block's progress", async () => {
    const user = await api.signIn();
    const [a, b] = assessmentPair();
    await upload(user, a);
    await upload(user, b);
    await storeAsBefore185();
    await startUp();

    vi.setSystemTime(new Date(WEEK_2));
    const slug = "dumbbell-lateral-raise";
    const seeded = levelOf(await latestAssessment(user), slug);
    if (seeded?.unit !== "kg") throw new Error("The lateral raise has no load");
    await upload(user, at(3, [{ slug, sets: [lifted(seeded.kg, seeded.reps), lifted(seeded.kg, seeded.reps)] }]));
    const progressed = levelOf(await latestAssessment(user), slug);
    expect(progressed).toMatchObject({ reps: seeded.reps + 1 });

    vi.setSystemTime(new Date(DELOAD_WEEK));
    // The deload week moves nothing
    await upload(user, at(3, [{ slug, sets: [lifted(seeded.kg, 12), lifted(seeded.kg, 12)] }]));
    expect(levelOf(await latestAssessment(user), slug)).toEqual(progressed);

    const [a2, b2] = assessmentPair();
    await upload(user, a2);
    await upload(user, b2);
    const retaken = await latestAssessment(user);
    expect(retaken?.assessment).toMatchObject({ workoutIds: [a2.id, b2.id], lastStartedAt: b2.startedAt });
    expect(levelOf(retaken, slug)).toEqual(progressed);
    expect(levelOf(retaken, "goblet-squat")).toMatchObject({ movedBy: { workoutId: b2.id } });
  });
});

const levelOf = (latest: LatestAssessment, slug: string) => latest?.workingLevels.find((level) => level.slug === slug);

async function latestAssessment(user: TestUser) {
  return (await user.get("/assessments/latest")).body as LatestAssessment;
}

// Puts every stored Assessment, and the collection's indexes, back as they were before #185. Imported here, not at the
// top, as the database client reads MONGODB_URI when it loads
async function storeAsBefore185() {
  const { assessments } = await import("../assessments");
  await assessments.dropIndexes();
  // Other tests' single ones, which #186 brought and the old indexes don't take
  await assessments.deleteMany({ workoutIds: { $size: 1 } });
  await assessments.updateMany({ workoutIds: { $exists: true } }, [
    {
      $set: {
        aWorkoutId: { $arrayElemAt: ["$workoutIds", 0] },
        bWorkoutId: { $arrayElemAt: ["$workoutIds", 1] },
        bStartedAt: "$lastStartedAt",
      },
    },
    { $unset: ["workoutIds", "lastStartedAt"] },
  ]);
  await assessments.createIndex({ clerkUserId: 1, bStartedAt: -1 });
  await assessments.createIndex({ clerkUserId: 1, aWorkoutId: 1 }, { unique: true });
  await assessments.createIndex({ clerkUserId: 1, bWorkoutId: 1 }, { unique: true });
}

// A deploy's start, which migrates
async function startUp() {
  const { buildApp } = await import("../app");
  const app = await buildApp({
    logger: false,
    foodSources: { search: async () => ({ generic: [], branded: [] }), byBarcode: async () => null },
    failOnSetupError: true,
  });
  await app.close();
}
