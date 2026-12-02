import { inUnitToStep, type WeightTrend, type WeightUnit } from "@fit/shared";
import { weighInDateLabel } from "../nutrition/weigh-in";
import { weightLabel } from "../workouts/format";
import { type ChartRange, lineChart, RANGE_OPTIONS } from "./chart";

// A signed number to a tenth, with a real minus: "−0.4", "+2"
const signed = (value: number) => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value).toLocaleString()}`;

const change = (kg: number, unit: WeightUnit) => `${signed(inUnitToStep(kg, unit, 0.1))} ${unit}`;

// The weight trend on Progress (spec #214 stories 10 to 18): each Weigh-in a point, in the user's unit, with the two
// changes as its headline. Under 2 Weigh-ins, what it needs instead
export function weightTrendView(trend: WeightTrend, unit: WeightUnit, range: ChartRange, today: string) {
  const { weighIns, sinceFirstKg, lastFourWeeksKg } = trend;
  if (weighIns.length < 2) return { kind: "empty" as const, message: "Your trend shows after 2 Weigh-ins" };

  const changes: { big: string; label: string }[] = [];
  if (sinceFirstKg !== null) changes.push({ big: change(sinceFirstKg, unit), label: "since your first Weigh-in" });
  if (lastFourWeeksKg !== null) changes.push({ big: change(lastFourWeeksKg, unit), label: "over the last 4 weeks" });

  const chart = lineChart({
    // One a week, so the week names it
    points: weighIns.map(({ week, date, kg }) => ({ id: week, date, value: inUnitToStep(kg, unit, 0.1) })),
    range,
    today,
  });
  const details = Object.fromEntries(
    weighIns.map(({ week, date, kg }) => [week, { date: weighInDateLabel(date), weight: weightLabel(kg, unit) }]),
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
