import type { LatestAssessment, WorkingLevel, WorkingLevelLogEntry, Workout } from "@fit/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestUser, useRouteTestApi } from "../test/route-test-api";
import { at, currentPlan, upload, workingLevels } from "../test/uploads";
import { assessmentPair, held, lifted } from "../test/workouts";

const api = useRouteTestApi();

// The Working Level log (#215, spec #214 stories 68–70). The user is the harness's dumbbells-at-home user (8–24 kg in
// 2 kg steps) in UTC, whose Assessment seeds the one-arm row at 14 kg × 8. They're assessed on Wednesday 11 November
// 2026, so their Block starts on Monday 9 November and its deload week is the week of Monday 7 December. Only the clock
// is faked. Until GET /progress/strength/:slug (#219) shows it, the log is read through its read function
const ASSESSED = "2026-11-11T15:00:00Z";
const WEEK_2 = "2026-11-18T15:00:00Z";
const DELOAD_WEEK = "2026-12-09T15:00:00Z";
const ROW = "one-arm-dumbbell-row";

const setClock = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setClock(ASSESSED);
});
afterEach(() => {
  vi.useRealTimers();
});

async function movesOf(user: TestUser, slug: string): Promise<WorkingLevelLogEntry[]> {
  // After the harness has set MONGODB_URI, which db.ts reads
  const { findWorkingLevelMoves } = await import("../working-level-log");
  return findWorkingLevelMoves(user.id, slug);
}

async function assessedUser() {
  const user = await api.signIn();
  const [a, b] = assessmentPair();
  await upload(user, a);
  await upload(user, b);
  return { user, b };
}

const workoutMoves = (moves: WorkingLevelLogEntry[]) => moves.filter(({ cause }) => cause.kind === "workout");

describe("the Working Level log at upload (#215)", () => {
  // Story 68
  it("records a move with the Workout as its cause and the Workout's date", async () => {
    const { user } = await assessedUser();
    setClock(WEEK_2);
    const row = at(3, [{ slug: ROW, sets: [lifted(14, 8), lifted(14, 8)] }]);
    await upload(user, row);

    expect(workoutMoves(await movesOf(user, ROW))).toEqual([
      {
        date: row.startedAt,
        slug: ROW,
        from: { unit: "kg", kg: 14, reps: 8 },
        to: { unit: "kg", kg: 14, reps: 9 },
        cause: { kind: "workout", workoutId: row.id },
      },
    ]);
  });

  // Story 70: a retry of the same upload, as the phone sends after a lost answer
  it("records nothing new when the same Workout is uploaded again", async () => {
    const { user } = await assessedUser();
    setClock(WEEK_2);
    const row = at(3, [{ slug: ROW, sets: [lifted(14, 8), lifted(14, 8)] }]);
    await upload(user, row);
    expect((await user.post("/workouts", row)).statusCode).toBe(200);

    expect(workoutMoves(await movesOf(user, ROW))).toHaveLength(1);
  });

  // Story 70: a Pending Workout that syncs after a later one has moved the level
  it("records nothing for a late Pending Workout", async () => {
    const { user } = await assessedUser();
    setClock(WEEK_2);
    const late = at(30, [{ slug: ROW, sets: [lifted(14, 8), lifted(14, 8)] }]);
    const later = at(3, [{ slug: ROW, sets: [lifted(14, 8), lifted(14, 8)] }]);
    await upload(user, later);
    await upload(user, late);

    expect(workoutMoves(await movesOf(user, ROW)).map(({ cause }) => cause)).toEqual([
      { kind: "workout", workoutId: later.id },
    ]);
  });

  // A Miss counts against the level but leaves its target where it was, so there's no move to draw
  it("records nothing when the Workout leaves the target where it was", async () => {
    const { user } = await assessedUser();
    setClock(WEEK_2);
    await upload(user, at(3, [{ slug: ROW, sets: [lifted(14, 5), lifted(14, 5)] }]));

    expect((await workingLevels(user)).get(ROW)).toMatchObject({ kg: 14, reps: 8, misses: 1 });
    expect(workoutMoves(await movesOf(user, ROW))).toEqual([]);
  });

  it("keeps each user's moves apart", async () => {
    const { user } = await assessedUser();
    const { user: other } = await assessedUser();
    setClock(WEEK_2);
    const row = at(3, [{ slug: ROW, sets: [lifted(14, 8), lifted(14, 8)] }]);
    await upload(user, row);

    expect(workoutMoves(await movesOf(user, ROW))).toHaveLength(1);
    expect(workoutMoves(await movesOf(other, ROW))).toEqual([]);
  });
});

describe("the Working Level log at an Assessment (#215)", () => {
  // Story 68: the first Assessment sets every level, from nothing
  it("records each Working Level an Assessment sets, with the Assessment as its cause", async () => {
    const { user, b } = await assessedUser();
    const latest = (await user.get("/assessments/latest")).body as LatestAssessment;
    const assessmentId = latest!.assessment.id;

    expect(await movesOf(user, ROW)).toEqual([
      {
        date: b.startedAt,
        slug: ROW,
        from: null,
        to: { unit: "kg", kg: 14, reps: 8 },
        cause: { kind: "assessment", assessmentId, retest: false },
      },
    ]);
    // Every level it set, each once
    for (const slug of (await workingLevels(user)).keys()) {
      expect((await movesOf(user, slug)).map(({ cause }) => cause)).toEqual([
        { kind: "assessment", assessmentId, retest: false },
      ]);
    }
  });

  // Story 68: a retest records the levels it replaces, from what they were; the ones it keeps don't move
  it("records each Working Level a retest replaces, from the level it had", async () => {
    const { user } = await assessedUser();
    setClock(WEEK_2);
    const trained = "dumbbell-lateral-raise";
    const level = (await workingLevels(user)).get(trained) as Extract<WorkingLevel, { unit: "kg" }>;
    await upload(user, at(3, [{ slug: trained, sets: [lifted(level.kg, level.reps), lifted(level.kg, level.reps)] }]));

    setClock(DELOAD_WEEK);
    const [a, b] = strongerAssessmentPair();
    await upload(user, a);
    await upload(user, b);
    const retest = (await user.get("/assessments/latest")).body as LatestAssessment;
    const squat = (await workingLevels(user)).get("goblet-squat") as Extract<WorkingLevel, { unit: "kg" }>;

    expect((await movesOf(user, "goblet-squat")).at(-1)).toEqual({
      date: b.startedAt,
      slug: "goblet-squat",
      from: { unit: "kg", kg: 12, reps: 8 },
      to: { unit: "kg", kg: squat.kg, reps: 8 },
      cause: { kind: "assessment", assessmentId: retest!.assessment.id, retest: true },
    });
    // Trained in the last Block and not tested: its progress stays, so the retest doesn't move it
    const kinds = (await movesOf(user, trained)).map(({ cause }) => cause.kind);
    expect(kinds.filter((kind) => kind !== "deload")).toEqual(["assessment", "workout"]);
  });
});

describe("the Working Level log in the deload week (#215)", () => {
  // Story 69: the lighter targets, from the Monday of the deload week, when the Coach first prescribes them
  it("records the deload week's lighter targets with the deload week as their cause", async () => {
    const { user } = await assessedUser();
    setClock(DELOAD_WEEK);
    await currentPlan(user);

    expect((await movesOf(user, ROW)).filter(({ cause }) => cause.kind === "deload")).toEqual([
      {
        date: "2026-12-07T00:00:00.000Z",
        slug: ROW,
        // 14 kg less 10% is 12.6 kg, rounded down to the 12 kg dumbbells, for the same 8 reps
        from: { unit: "kg", kg: 14, reps: 8 },
        to: { unit: "kg", kg: 12, reps: 8 },
        cause: { kind: "deload", weekStart: "2026-12-07" },
      },
    ]);
  });

  // Story 70: the plan is rebuilt after every upload and on Today, but the week is one move per Exercise
  it("records each deload move once however often the plan is rebuilt", async () => {
    const { user } = await assessedUser();
    setClock(DELOAD_WEEK);
    await currentPlan(user);
    await upload(user, at(3, [{ slug: ROW, sets: [lifted(12, 8), lifted(12, 8)] }]));
    await currentPlan(user);

    expect(await movesOf(user, ROW)).toMatchObject([
      { cause: { kind: "assessment" } },
      { cause: { kind: "deload", weekStart: "2026-12-07" } },
    ]);
  });

  it("records nothing outside the deload week", async () => {
    const { user } = await assessedUser();
    setClock(WEEK_2);
    await currentPlan(user);

    expect((await movesOf(user, ROW)).map(({ cause }) => cause.kind)).toEqual(["assessment"]);
  });
});

// A retake, stronger on the goblet squat than assessmentPair's
function strongerAssessmentPair(): [Workout, Workout] {
  const a = at(
    30,
    [
      { slug: "goblet-squat", sets: [lifted(14, 5, 7), lifted(16, 5, 8), lifted(18, 5, 9)] },
      { slug: "dumbbell-romanian-deadlift", sets: [lifted(18, 5, 7), lifted(22, 5, 8), lifted(24, 5, 9)] },
      { slug: "plank", sets: [held(120)] },
    ],
    { assessment: "A" },
  );
  const b = at(
    6,
    [
      { slug: "dumbbell-floor-press", sets: [lifted(14, 5, 8), lifted(16, 5, 9)] },
      { slug: "one-arm-dumbbell-row", sets: [lifted(18, 5, 8), lifted(20, 5, 9)] },
    ],
    { assessment: "B" },
  );
  return [a, b];
}
