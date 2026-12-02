import { type TrendWeighIn, waistInUnit, waistUnitOf, type WeightUnit } from "@fit/shared";
import { BODY_FAT_STEADY, measureChange, WAIST_STEADY_CM } from "@fit/engines";
import { weighInDateLabel } from "../nutrition/weigh-in";
import { type ChartRange, lineChart, RANGE_OPTIONS } from "./chart";

// The two measures entered, optionally, with a Weigh-in (spec #226 stories 5 and 7)
export type Measure = "waist" | "bodyFat";

// A signed number, with a real minus: "−1.5", "+0.8"
const signed = (value: number) => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value).toLocaleString()}`;

// Each measure's reading from a Weigh-in as stored; that, or a change in it, in the user's unit to a tenth; and its
// unit as written after a number. A change is worked out from the stored readings, so their rounding doesn't throw it
const MEASURES: Record<
  Measure,
  {
    name: string;
    // Under this much change over the 28 days is steady
    steady: number;
    of: (weighIn: TrendWeighIn) => number | undefined;
    inUnit: (stored: number, unit: WeightUnit) => number;
    suffix: (unit: WeightUnit) => string;
  }
> = {
  waist: {
    name: "waist",
    steady: WAIST_STEADY_CM,
    of: ({ waistCm }) => waistCm,
    inUnit: waistInUnit,
    suffix: (unit) => ` ${waistUnitOf(unit)}`,
  },
  bodyFat: {
    name: "body fat",
    steady: BODY_FAT_STEADY,
    of: ({ bodyFatPercent }) => bodyFatPercent,
    inUnit: (percent) => Math.round(percent * 10) / 10,
    suffix: () => "%",
  },
};

// The Waist or Body Fat chart on Progress (spec #226 stories 12 and 13): a dot for each Weigh-in that has the reading,
// joined by a line, in the user's unit, with the change over the last 4 weeks as its headline: the Goal Check's (story
// 24), a line fitted through the readings in the 28 days up to the latest Weigh-in, so the headline and the verdict
// agree; null without 2 readings in them at least 14 days apart. null under 2 readings, when Progress leaves the chart
// out
export function measureTrendView(
  weighIns: readonly TrendWeighIn[],
  measure: Measure,
  unit: WeightUnit,
  range: ChartRange,
  today: string,
) {
  const { name, steady, of, inUnit, suffix } = MEASURES[measure];
  const readings = weighIns.flatMap((weighIn) => {
    const value = of(weighIn);
    return value === undefined ? [] : [{ date: weighIn.date, value }];
  });
  if (readings.length < 2) return null;

  const change = measureChange(readings, weighIns.at(-1)!.date, steady)?.change;
  const written = (value: number) => `${inUnit(value, unit).toLocaleString()}${suffix(unit)}`;
  const rangeLabel = RANGE_OPTIONS.find((option) => option.value === range)!.label;

  return {
    change:
      change === undefined
        ? null
        : { big: `${signed(inUnit(change, unit))}${suffix(unit)}`, label: "over the last 4 weeks" },
    // One a day, so the date names it
    chart: lineChart({
      points: readings.map(({ date, value }) => ({ id: date, date, value: inUnit(value, unit) })),
      range,
      today,
    }),
    details: Object.fromEntries(
      readings.map(({ date, value }) => [date, { date: weighInDateLabel(date), value: written(value) }]),
    ),
    noneInRange: `No ${name} readings in the last ${rangeLabel}`,
  };
}
