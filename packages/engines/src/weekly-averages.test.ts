import { describe, expect, it } from "vitest";
import { weeklyAverages } from "./weekly-averages";

// Spec #226 story 14: each week's weight is the mean of its Weigh-ins
describe("weeklyAverages", () => {
  it("averages several Weigh-ins in a week into one weight for it", () => {
    // Monday 16, Wednesday 18 and Sunday 22 November are one week: (80 + 79.5 + 79.3) ÷ 3 = 79.6
    const weighIns = [
      { date: "2026-11-16", kg: 80 },
      { date: "2026-11-18", kg: 79.5 },
      { date: "2026-11-22", kg: 79.3 },
    ];

    expect(weeklyAverages(weighIns)).toEqual([{ week: "2026-11-16", kg: 79.6 }]);
  });

  it("runs each week Monday to Sunday, one per week with a Weigh-in, oldest first, in any order given", () => {
    // Sunday 15 November is the week before Monday 16's; no Weigh-in the week of 23 November
    const weighIns = [
      { date: "2026-12-01", kg: 78 },
      { date: "2026-11-16", kg: 79 },
      { date: "2026-11-15", kg: 80 },
      { date: "2026-11-10", kg: 81 },
    ];

    expect(weeklyAverages(weighIns)).toEqual([
      { week: "2026-11-09", kg: 80.5 },
      { week: "2026-11-16", kg: 79 },
      { week: "2026-11-30", kg: 78 },
    ]);
  });

  it("has no weeks without Weigh-ins", () => {
    expect(weeklyAverages([])).toEqual([]);
  });
});
