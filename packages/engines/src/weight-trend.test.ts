import { describe, expect, it } from "vitest";
import { weightTrend } from "./weight-trend";

const weighIn = (date: string, week: string, kg: number) => ({ date, week, kg });

// The weight trend: every Weigh-in for its dot, a line through the weekly averages, and the headline changes read from
// those averages (spec #214 story 12, #226 stories 9 and 10)
describe("weightTrend", () => {
  it("answers the change since the first week and over the last 4 weeks, one Weigh-in a week", () => {
    const weighIns = [
      weighIn("2026-09-02", "2026-08-31", 80),
      weighIn("2026-09-09", "2026-09-07", 79.6),
      weighIn("2026-09-16", "2026-09-14", 79.2),
      weighIn("2026-09-23", "2026-09-21", 79),
      weighIn("2026-09-30", "2026-09-28", 78.4),
      weighIn("2026-10-07", "2026-10-05", 78.8),
    ];

    // 5 Oct's week less 31 Aug's, and less 7 Sep's, 4 weeks before it
    expect(weightTrend(weighIns)).toMatchObject({ weighIns, sinceFirstKg: -1.2, lastFourWeeksKg: -0.8 });
  });

  it("draws its line through each week's average and reads the headlines from them", () => {
    const weighIns = [
      // 80.4 and 79.6 average 80
      weighIn("2026-09-01", "2026-08-31", 80.4),
      weighIn("2026-09-05", "2026-08-31", 79.6),
      weighIn("2026-09-09", "2026-09-07", 79.5),
      // 79.2, 78.6 and 78.6 average 78.8; a light Sunday morning alone would read 78.6
      weighIn("2026-09-28", "2026-09-28", 79.2),
      weighIn("2026-09-30", "2026-09-28", 78.6),
      weighIn("2026-10-04", "2026-09-28", 78.6),
    ];

    expect(weightTrend(weighIns)).toEqual({
      weighIns,
      weeklyAverages: [
        { week: "2026-08-31", kg: 80 },
        { week: "2026-09-07", kg: 79.5 },
        { week: "2026-09-28", kg: 78.8 },
      ],
      // 78.8 less 80, and 78.8 less 31 Aug's week, the latest at least 4 weeks before 28 Sep's
      sinceFirstKg: -1.2,
      lastFourWeeksKg: -1.2,
    });
  });

  it("takes the last 4 weeks from the latest week at least 4 weeks before, when a week was missed", () => {
    const weighIns = [
      weighIn("2026-09-02", "2026-08-31", 80),
      weighIn("2026-09-30", "2026-09-28", 81),
      weighIn("2026-10-07", "2026-10-05", 82.5),
    ];

    expect(weightTrend(weighIns)).toMatchObject({ sinceFirstKg: 2.5, lastFourWeeksKg: 2.5 });
  });

  it("has no change over the last 4 weeks until a week with a Weigh-in is 4 weeks old", () => {
    const weighIns = [
      weighIn("2026-09-02", "2026-08-31", 80),
      weighIn("2026-09-09", "2026-09-07", 79.5),
      weighIn("2026-09-16", "2026-09-14", 79),
    ];

    expect(weightTrend(weighIns)).toMatchObject({ sinceFirstKg: -1, lastFourWeeksKg: null });
  });

  // Spec #214 story 16: one week is no trend, however many Weigh-ins it has
  it("has no changes with only one week of Weigh-ins, or none", () => {
    const oneWeek = [weighIn("2026-09-02", "2026-08-31", 80), weighIn("2026-09-04", "2026-08-31", 79)];

    expect(weightTrend(oneWeek)).toEqual({
      weighIns: oneWeek,
      weeklyAverages: [{ week: "2026-08-31", kg: 79.5 }],
      sinceFirstKg: null,
      lastFourWeeksKg: null,
    });
    expect(weightTrend([])).toEqual({ weighIns: [], weeklyAverages: [], sinceFirstKg: null, lastFourWeeksKg: null });
  });
});
