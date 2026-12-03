import { TARGET_RATES } from "@fit/engines";
import { type Goal, inUnitToStep, type TargetRate, type WeightUnit } from "@fit/shared";

// A Target Rate's ends as it's written: a steady band as its size either way, otherwise its end nearer zero first
export function targetRateEnds({ min, max }: TargetRate): { steady: number } | { near: number; far: number } {
  if (min === -max) return { steady: max };
  return Math.abs(min) < Math.abs(max) ? { near: min, far: max } : { near: max, far: min };
}

// A weekly change of this % of the weight, in the unit to a tenth: "0.9"
const inUnit = (percent: number, weightKg: number, unit: WeightUnit) =>
  inUnitToStep((Math.abs(percent) * weightKg) / 100, unit, 0.1).toLocaleString();

// The Goal's Target Rate on Profile, under the Goal (spec #226 story 18): as % of body weight a week and in the user's
// unit at their weight. "Lose 0.5–1% a week: 0.9–1.8 lb at your weight"
export function targetRateLine(goal: Goal, weightKg: number, unit: WeightUnit) {
  const ends = targetRateEnds(TARGET_RATES[goal]);
  if ("steady" in ends) {
    const { steady } = ends;
    return `Hold steady within ±${steady}% a week: ±${inUnit(steady, weightKg, unit)} ${unit} at your weight`;
  }
  const { near, far } = ends;
  const verb = near < 0 ? "Lose" : "Gain";
  const range = (value: (percent: number) => string) => `${value(near)}–${value(far)}`;
  return `${verb} ${range((percent) => String(Math.abs(percent)))}% a week: ${range((percent) => inUnit(percent, weightKg, unit))} ${unit} at your weight`;
}
