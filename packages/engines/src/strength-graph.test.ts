import type { WorkingLevelLogEntry } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { workingLevelLine } from "./strength-graph";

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
