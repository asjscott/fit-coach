import { fromKg, inUnitToStep, type TrendWeighIn, type WeightTrend, type WeightUnit } from "@fit/shared";
import { weighInDateLabel } from "../nutrition/weigh-in";
import { weightLabel } from "../workouts/format";
import { type ChartRange, lineChart, RANGE_OPTIONS } from "./chart";

// A signed number to a tenth, with a real minus: "−0.4", "+2"
const signed = (value: number) => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value).toLocaleString()}`;

const change = (kg: number, unit: WeightUnit) => `${signed(inUnitToStep(kg, unit, 0.1))} ${unit}`;

const DAY_MS = 86_400_000;

// The middle of a week's Weigh-ins' days, rounded to a day, where its average is drawn
function middleDay(weighIns: readonly TrendWeighIn[]) {
  const days = weighIns.map(({ date }) => Date.parse(`${date}T00:00:00Z`) / DAY_MS);
  const middle = Math.round(days.reduce((sum, day) => sum + day, 0) / days.length);
  return new Date(middle * DAY_MS).toISOString().slice(0, 10);
}

// The weight trend on Progress (spec #214 stories 10 to 18, #226 stories 9 and 10): a dot for each Weigh-in, in the
// user's unit, a line through each week's average, the Goal's Target Rate as a band sloping over the 4 weeks to
// the latest Weigh-in (story 11), and the two changes, from the averages, as its headline. Under 2 Weigh-ins, what it needs
// instead
export function weightTrendView(trend: WeightTrend, unit: WeightUnit, range: ChartRange, today: string) {
  const { weighIns, weeklyAverages, sinceFirstKg, lastFourWeeksKg, targetBand } = trend;
  if (weighIns.length < 2) return { kind: "empty" as const, message: "Your trend shows after 2 Weigh-ins" };

  const changes: { big: string; label: string }[] = [];
  if (sinceFirstKg !== null) changes.push({ big: change(sinceFirstKg, unit), label: "since your first week" });
  if (lastFourWeeksKg !== null) changes.push({ big: change(lastFourWeeksKg, unit), label: "over the last 4 weeks" });

  const chart = lineChart({
    // One a day, so the date names it
    points: weighIns.map(({ date, kg }) => ({ id: date, date, value: inUnitToStep(kg, unit, 0.1) })),
    trend: weeklyAverages.map(({ week, kg }) => ({
      date: middleDay(weighIns.filter((weighIn) => weighIn.week === week)),
      value: inUnitToStep(kg, unit, 0.1),
    })),
    slopedBand: targetBand
      ? {
          from: targetBand.from,
          value: fromKg(targetBand.kg, unit),
          perWeek: { min: fromKg(targetBand.kgPerWeek.min, unit), max: fromKg(targetBand.kgPerWeek.max, unit) },
        }
      : undefined,
    range,
    today,
  });
  const details = Object.fromEntries(
    weighIns.map(({ date, kg }) => [date, { date: weighInDateLabel(date), weight: weightLabel(kg, unit) }]),
  );
  const rangeLabel = RANGE_OPTIONS.find((option) => option.value === range)!.label;

  return {
    kind: "chart" as const,
    changes,
    chart,
    details,
    noneInRange: `No Weigh-ins in the last ${rangeLabel}`,
  };
}
