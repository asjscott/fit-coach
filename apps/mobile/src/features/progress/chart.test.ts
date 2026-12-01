import { describe, expect, it } from "vitest";
import { lineChart } from "./chart";

const point = (date: string, value: number) => ({ id: date, date, value });

describe("a Progress chart", () => {
  // Spec #214 story 15: All by default, from the first point to today
  it("spans All from the first point to today, each point placed by its date and value", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 80), point("2026-09-11", 79), point("2026-09-21", 78)],
      range: "all",
      today: "2026-10-01",
    });

    expect(chart.points).toEqual([
      expect.objectContaining({ id: "2026-09-01", x: 0, y: 1 }),
      expect.objectContaining({ id: "2026-09-11", x: 1 / 3, y: 0.5 }),
      expect.objectContaining({ id: "2026-09-21", x: 2 / 3, y: 0 }),
    ]);
  });

  it("spans 3 or 6 months back from today, leaving out the points before", () => {
    const points = [point("2026-03-15", 85), point("2026-06-30", 82), point("2026-07-01", 81), point("2026-10-01", 80)];

    const threeMonths = lineChart({ points, range: "3m", today: "2026-10-01" });
    const sixMonths = lineChart({ points, range: "6m", today: "2026-10-01" });

    expect(threeMonths.points.map(({ id, x }) => [id, x])).toEqual([
      ["2026-07-01", 0],
      ["2026-10-01", 1],
    ]);
    expect(sixMonths.points.map(({ id }) => id)).toEqual(["2026-06-30", "2026-07-01", "2026-10-01"]);
  });

  it("numbers its value axis in round steps that just take in every point", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 79.9), point("2026-09-08", 78.4)],
      range: "all",
      today: "2026-09-08",
    });

    expect(chart.valueTicks).toEqual([
      { at: 0, value: 78 },
      { at: 0.25, value: 78.5 },
      { at: 0.5, value: 79 },
      { at: 0.75, value: 79.5 },
      { at: 1, value: 80 },
    ]);
    expect(chart.points[0]!.y).toBeCloseTo(0.95);
    expect(chart.points[1]!.y).toBeCloseTo(0.2);
  });

  // Spec #214 story 58: one Workout shows its single point
  it("draws a single point in the middle of its axes", () => {
    const chart = lineChart({ points: [point("2026-09-01", 100)], range: "all", today: "2026-09-01" });

    expect(chart.points).toEqual([expect.objectContaining({ x: 0.5, y: 0.5 })]);
  });

  it("has no points in a range with none", () => {
    const chart = lineChart({ points: [point("2026-01-01", 80)], range: "3m", today: "2026-10-01" });

    expect(chart.points).toEqual([]);
  });

  // Spec #214 stories 14 and 54: each point's tap target reaches halfway to its neighbours, so the whole width is
  // tappable and no two targets overlap
  it("gives each point the slot of the plot nearest it", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 80), point("2026-09-11", 79), point("2026-09-21", 78)],
      range: "all",
      today: "2026-09-21",
    });

    expect(chart.points.map(({ slot }) => slot)).toEqual([
      { left: 0, width: 0.25 },
      { left: 0.25, width: 0.5 },
      { left: 0.75, width: 0.25 },
    ]);
  });

  it("marks the first of each month on the time axis", () => {
    const chart = lineChart({ points: [point("2026-08-17", 80)], range: "all", today: "2026-10-12" });

    expect(chart.timeTicks.map(({ date }) => date)).toEqual(["2026-09-01", "2026-10-01"]);
    expect(chart.timeTicks[0]!.at).toBeCloseTo(15 / 56);
  });

  it("marks fewer months when there are too many to read", () => {
    const chart = lineChart({ points: [point("2025-01-01", 80)], range: "all", today: "2026-10-01" });

    expect(chart.timeTicks.length).toBeLessThanOrEqual(6);
    expect(chart.timeTicks[0]!.date).toBe("2025-01-01");
  });

  // Spec #214 stories 59 to 61: Block starts and Assessments as vertical markers, deload weeks as shaded bands. All
  // starts at the first point, so one before it is outside
  it("places markers and bands by date, leaving out those outside the range", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 80), point("2026-09-21", 78)],
      markers: [
        { id: "before", date: "2026-08-01" },
        { id: "block", date: "2026-09-11" },
      ],
      bands: [
        { id: "deload", from: "2026-09-16", to: "2026-09-22" },
        { id: "earlier", from: "2026-07-01", to: "2026-07-07" },
        { id: "started before", from: "2026-08-28", to: "2026-09-03" },
      ],
      range: "all",
      today: "2026-10-01",
    });

    expect(chart.markers).toEqual([{ id: "block", x: 1 / 3 }]);
    // A band covers its days whole: 16 to 22 September ends where 23 September starts
    expect(chart.bands).toEqual([
      { id: "deload", x: 15 / 30, width: 7 / 30 },
      { id: "started before", x: 0, width: 3 / 30 },
    ]);
  });
});
