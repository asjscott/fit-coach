import type { TrendWeighIn } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { measureTrendView } from "./measure-trend";

const shown = (view: ReturnType<typeof measureTrendView>) => {
  if (!view) throw new Error("expected a chart");
  return view;
};

// Weigh-ins over 5 weeks, a Waist and Body Fat % with some of them
const weighIns: TrendWeighIn[] = [
  { date: "2026-09-02", week: "2026-08-31", kg: 80, waistCm: 88, bodyFatPercent: 20 },
  { date: "2026-09-09", week: "2026-09-07", kg: 79.6, waistCm: 87.5 },
  { date: "2026-09-16", week: "2026-09-14", kg: 79.4 },
  { date: "2026-09-30", week: "2026-09-28", kg: 79.2, waistCm: 86.5, bodyFatPercent: 19.2 },
  { date: "2026-10-07", week: "2026-10-05", kg: 79, waistCm: 86 },
];

describe("the Waist and Body Fat charts", () => {
  // Spec #226 stories 8 and 12: each only once there are 2 readings
  it("isn't there under 2 readings", () => {
    const one = weighIns.map(({ bodyFatPercent, ...weighIn }) =>
      weighIn.date === "2026-09-02" ? { ...weighIn, bodyFatPercent } : weighIn,
    );

    expect(measureTrendView(one, "bodyFat", "kg", "all", "2026-10-07")).toBeNull();
    expect(
      measureTrendView(
        weighIns.map(({ date, week, kg }) => ({ date, week, kg })),
        "waist",
        "kg",
        "all",
        "2026-10-07",
      ),
    ).toBeNull();
  });

  // Spec #226 story 13: a dot for each reading, its date and value when tapped
  it("plots each Waist, in cm with kg and inches with lb", () => {
    const kg = shown(measureTrendView(weighIns, "waist", "kg", "all", "2026-10-07"));
    const lb = shown(measureTrendView(weighIns, "waist", "lb", "all", "2026-10-07"));

    expect(kg.chart.points.map(({ id }) => id)).toEqual(["2026-09-02", "2026-09-09", "2026-09-30", "2026-10-07"]);
    expect(kg.chart.joinsPoints).toBe(true);
    expect(kg.details["2026-09-09"]).toEqual({ date: expect.stringContaining("9"), value: "87.5 cm" });
    // 87.5 cm is 34.45 in
    expect(lb.details["2026-09-09"]!.value).toBe("34.4 in");
  });

  it("plots each Body Fat %", () => {
    const view = shown(measureTrendView(weighIns, "bodyFat", "lb", "all", "2026-10-07"));

    expect(view.chart.points.map(({ id }) => id)).toEqual(["2026-09-02", "2026-09-30"]);
    expect(view.details["2026-09-30"]!.value).toBe("19.2%");
  });

  // Spec #226 stories 12 and 24: the change over the last 4 weeks, the Goal Check's: a line fitted through the readings
  // in the 28 days up to the latest Weigh-in
  describe("over the last 4 weeks", () => {
    // 7 September is 28 days before the latest Weigh-in on 5 October, outside them
    const fourWeeks: TrendWeighIn[] = [
      { date: "2026-09-07", week: "2026-09-07", kg: 80, waistCm: 95, bodyFatPercent: 25 },
      { date: "2026-09-14", week: "2026-09-14", kg: 80, waistCm: 88, bodyFatPercent: 20 },
      { date: "2026-09-28", week: "2026-09-28", kg: 80, waistCm: 87, bodyFatPercent: 19.5 },
      { date: "2026-10-05", week: "2026-10-05", kg: 80 },
    ];

    it("headlines the fitted line's change over the 28 days", () => {
      // 1 cm down in 14 days is 2 cm over 28
      expect(shown(measureTrendView(fourWeeks, "waist", "kg", "all", "2026-10-07")).change).toEqual({
        big: "−2 cm",
        label: "over the last 4 weeks",
      });
      // 2 cm is 0.79 in
      expect(shown(measureTrendView(fourWeeks, "waist", "lb", "all", "2026-10-07")).change!.big).toBe("−0.8 in");
      expect(shown(measureTrendView(fourWeeks, "bodyFat", "kg", "all", "2026-10-07")).change!.big).toBe("−1%");
    });

    it("has no change without 2 readings in them at least 14 days apart", () => {
      const closer = fourWeeks.map((weighIn) =>
        weighIn.date === "2026-09-14" ? { ...weighIn, date: "2026-09-15" } : weighIn,
      );

      expect(shown(measureTrendView(closer, "waist", "kg", "all", "2026-10-07")).change).toBeNull();
    });
  });

  it("says so when the range has no readings", () => {
    const view = shown(measureTrendView(weighIns, "waist", "kg", "3m", "2027-03-01"));

    expect(view.chart.points).toEqual([]);
    expect(view.noneInRange).toBe("No Waist readings in the last 3 months");
  });
});
