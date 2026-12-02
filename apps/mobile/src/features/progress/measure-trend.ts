import { type TrendWeighIn, waistInUnit, waistUnitOf, type WeightUnit } from "@fit/shared";
import { daysFrom } from "@fit/engines";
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
    of: (weighIn: TrendWeighIn) => number | undefined;
    inUnit: (stored: number, unit: WeightUnit) => number;
    suffix: (unit: WeightUnit) => string;
  }
> = {
  waist: {
    name: "waist",
    of: ({ waistCm }) => waistCm,
    inUnit: waistInUnit,
    suffix: (unit) => ` ${waistUnitOf(unit)}`,
  },
  bodyFat: {
    name: "body fat",
    of: ({ bodyFatPercent }) => bodyFatPercent,
    inUnit: (percent) => Math.round(percent * 10) / 10,
    suffix: () => "%",
  },
};

// The Waist or Body Fat chart on Progress (spec #226 stories 12 and 13): a dot for each Weigh-in that has the reading,
// joined by a line, in the user's unit, with the change over the last 4 weeks as its headline: the latest reading less
// the latest at least 28 days before it, as the weight trend reads its weeks, so null until a reading is that old.
// null under 2 readings, when Progress leaves the chart out
export function measureTrendView(
  weighIns: readonly TrendWeighIn[],
  measure: Measure,
  unit: WeightUnit,
  range: ChartRange,
  today: string,
) {
  const { name, of, inUnit, suffix } = MEASURES[measure];
  const readings = weighIns.flatMap((weighIn) => {
    const value = of(weighIn);
    return value === undefined ? [] : [{ date: weighIn.date, value }];
  });
  if (readings.length < 2) return null;

  const latest = readings.at(-1)!;
  const fourWeeksBefore = daysFrom(latest.date, -28);
  const start = readings.filter(({ date }) => date <= fourWeeksBefore).at(-1);
  const written = (value: number) => `${inUnit(value, unit).toLocaleString()}${suffix(unit)}`;
  const rangeLabel = RANGE_OPTIONS.find((option) => option.value === range)!.label;

  return {
    change: start
      ? { big: `${signed(inUnit(latest.value - start.value, unit))}${suffix(unit)}`, label: "over the last 4 weeks" }
      : null,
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
