import type { AssessmentPattern, WorkingLevelLogEntry } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { assessmentsTesting, strengthExercises, workingLevelLine } from "./strength-graph";

const ASSESSMENT = { kind: "assessment", assessmentId: "8d0d6c1e-8a6b-4bb0-9a49-0f6b1d0a3e11", retest: true } as const;
const DELOAD = { kind: "deload", weekStart: "2026-12-07" } as const;

// The Working Level line on the strength graph (spec #214 stories 55 and 69)
describe("workingLevelLine", () => {
  const deload: WorkingLevelLogEntry = {
    date: "2026-12-07T05:00:00.000Z",
    slug: "push-up",
    from: { unit: "reps", reps: 12 },
    to: { unit: "reps", reps: 8 },
    cause: DELOAD,
  };

  it("comes back up the Monday after the deload week, at midnight in the user's timezone", () => {
    expect(workingLevelLine([deload], "reps", "America/New_York")).toEqual([
      { date: "2026-12-07T05:00:00.000Z", value: 8 },
      { date: "2026-12-14T05:00:00.000Z", value: 12 },
    ]);
  });

  // The deload week's retest sets the level the next Block starts from
  it("stays where a retest in the deload week puts it", () => {
    const retest: WorkingLevelLogEntry = {
      date: "2026-12-10T18:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 12 },
      to: { unit: "reps", reps: 14 },
      cause: ASSESSMENT,
    };

    expect(workingLevelLine([deload, retest], "reps", "America/New_York")).toEqual([
      { date: "2026-12-07T05:00:00.000Z", value: 8 },
      { date: "2026-12-10T18:00:00.000Z", value: 14 },
    ]);
  });

  // A one-day spike back up and straight down again would read as noise (#214 Simulator checks)
  it("goes straight to a move in the week after the deload week, without coming back up first", () => {
    const retest: WorkingLevelLogEntry = {
      date: "2026-12-15T18:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 12 },
      to: { unit: "reps", reps: 10 },
      cause: ASSESSMENT,
    };

    expect(workingLevelLine([deload, retest], "reps", "America/New_York")).toEqual([
      { date: "2026-12-07T05:00:00.000Z", value: 8 },
      { date: "2026-12-15T18:00:00.000Z", value: 10 },
    ]);
  });

  // The new Block's first Workout can move the level the day before its retest (#214 Simulator re-run)
  it("skips a Workout's move that an Assessment replaces within a day", () => {
    const monday: WorkingLevelLogEntry = {
      date: "2026-12-14T17:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 12 },
      to: { unit: "reps", reps: 13 },
      cause: { kind: "workout", workoutId: "2f7f1c43-6a0e-4b5e-8f2d-9b8a8a6f8c11" },
    };
    const retest: WorkingLevelLogEntry = {
      date: "2026-12-15T17:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 13 },
      to: { unit: "reps", reps: 10 },
      cause: ASSESSMENT,
    };

    expect(workingLevelLine([deload, monday, retest], "reps", "America/New_York")).toEqual([
      { date: "2026-12-07T05:00:00.000Z", value: 8 },
      { date: "2026-12-15T17:00:00.000Z", value: 10 },
    ]);
  });

  it("keeps a Workout's move when the next Assessment is more than a day later", () => {
    const monday: WorkingLevelLogEntry = {
      date: "2026-12-21T17:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 12 },
      to: { unit: "reps", reps: 13 },
      cause: { kind: "workout", workoutId: "2f7f1c43-6a0e-4b5e-8f2d-9b8a8a6f8c11" },
    };
    const retest: WorkingLevelLogEntry = {
      date: "2026-12-23T17:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 13 },
      to: { unit: "reps", reps: 10 },
      cause: ASSESSMENT,
    };

    expect(workingLevelLine([monday, retest], "reps", "America/New_York")).toEqual([
      { date: "2026-12-21T17:00:00.000Z", value: 13 },
      { date: "2026-12-23T17:00:00.000Z", value: 10 },
    ]);
  });

  it("comes back up after the deload week when the next move is a week or more later", () => {
    const later: WorkingLevelLogEntry = {
      date: "2026-12-21T18:00:00.000Z",
      slug: "push-up",
      from: { unit: "reps", reps: 12 },
      to: { unit: "reps", reps: 13 },
      cause: { kind: "workout", workoutId: "2f7f1c43-6a0e-4b5e-8f2d-9b8a8a6f8c11" },
    };

    expect(workingLevelLine([deload, later], "reps", "America/New_York")).toEqual([
      { date: "2026-12-07T05:00:00.000Z", value: 8 },
      { date: "2026-12-14T05:00:00.000Z", value: 12 },
      { date: "2026-12-21T18:00:00.000Z", value: 13 },
    ]);
  });

  it("breaks where the level isn't on the graph's scale, such as a band level", () => {
    const band: WorkingLevelLogEntry = {
      date: "2026-11-11T15:00:00.000Z",
      slug: "band-row",
      from: null,
      to: { unit: "band", level: "light", reps: 10 },
      cause: ASSESSMENT,
    };

    expect(workingLevelLine([band], "e1rm", "UTC")).toEqual([{ date: band.date, value: null }]);
  });
});

// The strength graph's picker (spec #214 stories 49 and 51)
describe("strengthExercises", () => {
  const done = (slug: string, first: string, last = first) => ({ slug, first, last });

  it("lists the Exercises with a graph, most recently done first, without carries", () => {
    expect(
      strengthExercises([
        done("goblet-squat", "2026-11-01T10:00:00.000Z"),
        done("farmers-carry", "2026-11-01T10:00:00.000Z", "2026-11-20T10:00:00.000Z"),
        done("push-up", "2026-11-02T10:00:00.000Z", "2026-11-10T10:00:00.000Z"),
      ]),
    ).toEqual([
      { slug: "push-up", lastDone: "2026-11-10T10:00:00.000Z", movedUpFrom: null },
      { slug: "goblet-squat", lastDone: "2026-11-01T10:00:00.000Z", movedUpFrom: null },
    ]);
  });

  it("says when a ladder's harder variant moved up from the easier one: its first Workout", () => {
    expect(
      strengthExercises([
        done("push-up", "2026-11-01T10:00:00.000Z"),
        done("decline-push-up", "2026-11-05T10:00:00.000Z", "2026-11-20T10:00:00.000Z"),
      ]),
    ).toEqual([
      {
        slug: "decline-push-up",
        lastDone: "2026-11-20T10:00:00.000Z",
        movedUpFrom: { slug: "push-up", date: "2026-11-05T10:00:00.000Z" },
      },
      { slug: "push-up", lastDone: "2026-11-01T10:00:00.000Z", movedUpFrom: null },
    ]);
  });

  // The floor press lists push-ups as easier, but push-ups move up to decline push-ups
  it("links only the easier variant whose harder one this is, done before it", () => {
    const movedUp = (exercises: ReturnType<typeof strengthExercises>) =>
      exercises.map(({ movedUpFrom }) => movedUpFrom);

    expect(
      movedUp(
        strengthExercises([
          done("push-up", "2026-11-01T10:00:00.000Z"),
          done("dumbbell-floor-press", "2026-11-05T10:00:00.000Z"),
        ]),
      ),
    ).toEqual([null, null]);
    expect(
      movedUp(
        strengthExercises([
          done("decline-push-up", "2026-11-01T10:00:00.000Z"),
          done("push-up", "2026-11-05T10:00:00.000Z"),
        ]),
      ),
    ).toEqual([null, null]);
  });
});

// The strength graph's Assessment markers (spec #214 story 58)
describe("assessmentsTesting", () => {
  const test = (slug: string): AssessmentPattern => ({
    slug,
    topSet: { kind: "bodyweight", reps: 12, loggedAt: "2026-11-11T10:00:00.000Z" },
    maximum: 12,
    loadLimited: false,
    referenceStrength: 1,
    estimated: false,
  });
  const estimate: AssessmentPattern = { referenceStrength: 1, estimated: true };

  it("marks the Assessments that tested the Exercise, not those that estimated its Pattern", () => {
    const tested = { id: "a1", lastStartedAt: "2026-11-11T10:00:00.000Z", patterns: { push: test("push-up") } };
    const estimated = { id: "a2", lastStartedAt: "2026-12-11T10:00:00.000Z", patterns: { push: estimate } };
    const other = { id: "a3", lastStartedAt: "2027-01-11T10:00:00.000Z", patterns: { push: test("decline-push-up") } };

    expect(assessmentsTesting([tested, estimated, other], "push-up")).toEqual([
      { id: "a1", date: "2026-11-11T10:00:00.000Z" },
    ]);
  });
});
