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
      lines: [
        { id: "line before", date: "2026-08-31" },
        { id: "line", date: "2026-09-06" },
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
    // Plain lines, such as Block starts, go where markers do
    expect(chart.lines).toEqual([{ id: "line", x: 5 / 30 }]);
    // A band covers its days whole: 16 to 22 September ends where 23 September starts
    expect(chart.bands).toEqual([
      { id: "deload", x: 15 / 30, width: 7 / 30 },
      { id: "started before", x: 0, width: 3 / 30 },
    ]);
  });

  // Spec #226 story 11: the Target Rate as a band sloping from a value on a day, to the end of the plot
  it("draws a sloped band from its start to the end of the plot, taking its ends into the value axis", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 80), point("2026-09-29", 78)],
      slopedBand: { from: "2026-09-01", value: 80, perWeek: { min: -1, max: -0.5 } },
      range: "all",
      today: "2026-09-29",
    });

    // 4 weeks on, 76 and 78; the axis runs 76 to 80
    expect(chart.slopedBand).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: 1, y: 0.5 },
      { x: 0, y: 1 },
    ]);
  });

  it("cuts a sloped band starting before the plot at its edge, and has none without one", () => {
    const points = [point("2026-09-01", 80), point("2026-09-08", 78.5)];
    const chart = lineChart({
      points,
      // A week before the plot starts, at 81: 80 to 80.5 by 1 September, 79 to 80 by the 8th
      slopedBand: { from: "2026-08-25", value: 81, perWeek: { min: -1, max: -0.5 } },
      range: "all",
      today: "2026-09-08",
    });

    // The axis runs 78.5 to 80.5 in steps of 0.5
    expect(chart.slopedBand).toEqual([
      { x: 0, y: 0.75 },
      { x: 1, y: 0.25 },
      { x: 1, y: 0.75 },
      { x: 0, y: 1 },
    ]);
    expect(lineChart({ points, range: "all", today: "2026-09-08" }).slopedBand).toEqual([]);
  });

  // Spec #226 story 9: dots for each Weigh-in, and a line through each week's average in place of joining them
  it("draws a trend line through its own values, in place of joining the points, taking them into the value axis", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 80), point("2026-09-11", 79), point("2026-09-21", 78)],
      trend: [
        { date: "2026-07-01", value: 90 },
        { date: "2026-09-06", value: 79.5 },
        { date: "2026-09-21", value: 78.5 },
      ],
      range: "all",
      today: "2026-10-01",
    });

    // The one before the range is left out
    expect(chart.trend).toEqual([
      { x: 5 / 30, y: 0.75 },
      { x: 20 / 30, y: 0.25 },
    ]);
    expect(chart.joinsPoints).toBe(false);
    expect(lineChart({ points: [point("2026-09-01", 80)], range: "all", today: "2026-10-01" })).toMatchObject({
      trend: [],
      joinsPoints: true,
    });
  });

  // Spec #246 story 47: Fitness, Recent Load and Form, lines with no points, All from the first day of any
  it("draws lines of their own with no points, spanning All from their first day, taking them into the value axis", () => {
    const chart = lineChart({
      points: [],
      series: [
        {
          id: "fitness",
          points: [
            { date: "2026-09-01", value: 10 },
            { date: "2026-09-11", value: 20 },
          ],
        },
        { id: "form", points: [{ date: "2026-09-21", value: -20 }] },
      ],
      range: "all",
      today: "2026-10-01",
    });

    expect(chart.series).toEqual([
      {
        id: "fitness",
        line: [
          { x: 0, y: 0.75 },
          { x: 1 / 3, y: 1 },
        ],
      },
      { id: "form", line: [{ x: 2 / 3, y: 0 }] },
    ]);
    expect(chart.valueTicks.map((tick) => tick.value)).toEqual([-20, -10, 0, 10, 20]);
  });

  // A level, such as the Working Level (spec #214 story 55): held from each step until the next, the last until today
  it("draws a step line from each step to the next, the one before the range held from its start", () => {
    const chart = lineChart({
      points: [point("2026-09-11", 20), point("2026-09-21", 30)],
      steps: [
        { date: "2026-08-01", value: 10 },
        { date: "2026-09-21", value: 40 },
      ],
      range: "all",
      today: "2026-10-01",
    });

    // The value axis takes in the line too: 10 to 40 in steps of 10
    expect(chart.valueTicks.map(({ value }) => value)).toEqual([10, 20, 30, 40]);
    expect(chart.steps).toEqual([
      [
        { x: 0, y: 0 },
        { x: 0.5, y: 0 },
        { x: 0.5, y: 1 },
        { x: 1, y: 1 },
      ],
    ]);
  });

  it("breaks the step line where a step has no value, and leaves out steps after today", () => {
    const chart = lineChart({
      points: [point("2026-09-01", 10), point("2026-09-21", 20)],
      steps: [
        { date: "2026-09-01", value: 10 },
        { date: "2026-09-11", value: null },
        { date: "2026-09-21", value: 20 },
        { date: "2026-10-05", value: 30 },
      ],
      range: "all",
      today: "2026-10-01",
    });

    expect(chart.valueTicks.map(({ value }) => value)).toEqual([10, 12.5, 15, 17.5, 20]);
    expect(chart.steps).toEqual([
      [
        { x: 0, y: 0 },
        { x: 1 / 3, y: 0 },
      ],
      [
        { x: 2 / 3, y: 1 },
        { x: 1, y: 1 },
      ],
    ]);
  });
});
