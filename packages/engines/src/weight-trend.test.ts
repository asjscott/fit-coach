import { describe, expect, it } from "vitest";
import { weightTrend } from "./weight-trend";

const weighIn = (date: string, week: string, kg: number) => ({ date, week, kg });

// The weight trend's headline changes (spec #214 story 12)
describe("weightTrend", () => {
  it("answers the change since the first Weigh-in and over the last 4 weeks", () => {
    const weighIns = [
      weighIn("2026-09-02", "2026-08-31", 80),
      weighIn("2026-09-09", "2026-09-07", 79.6),
      weighIn("2026-09-16", "2026-09-14", 79.2),
      weighIn("2026-09-23", "2026-09-21", 79),
      weighIn("2026-09-30", "2026-09-28", 78.4),
      weighIn("2026-10-07", "2026-10-05", 78.8),
    ];

    // 7 Oct less 2 Sep, and 7 Oct less 9 Sep, whose week is 4 weeks before 7 Oct's
    expect(weightTrend(weighIns)).toEqual({ weighIns, sinceFirstKg: -1.2, lastFourWeeksKg: -0.8 });
  });

  it("takes the last 4 weeks from the latest Weigh-in at least 4 weeks before, when a week was missed", () => {
    const weighIns = [
      weighIn("2026-09-02", "2026-08-31", 80),
      weighIn("2026-09-30", "2026-09-28", 81),
      weighIn("2026-10-07", "2026-10-05", 82.5),
    ];

    expect(weightTrend(weighIns)).toMatchObject({ sinceFirstKg: 2.5, lastFourWeeksKg: 2.5 });
  });

  it("has no change over the last 4 weeks until a Weigh-in is 4 weeks old", () => {
    const weighIns = [
      weighIn("2026-09-02", "2026-08-31", 80),
      weighIn("2026-09-09", "2026-09-07", 79.5),
      weighIn("2026-09-16", "2026-09-14", 79),
    ];

    expect(weightTrend(weighIns)).toMatchObject({ sinceFirstKg: -1, lastFourWeeksKg: null });
  });

  // Spec #214 story 16: one Weigh-in is no trend
  it("has no changes with only one Weigh-in, or none", () => {
    const weighIns = [weighIn("2026-09-02", "2026-08-31", 80)];

    expect(weightTrend(weighIns)).toEqual({ weighIns, sinceFirstKg: null, lastFourWeeksKg: null });
    expect(weightTrend([])).toEqual({ weighIns: [], sinceFirstKg: null, lastFourWeeksKg: null });
  });
});
