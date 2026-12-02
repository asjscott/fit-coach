import { TARGET_RATES } from "@fit/engines";
import { type Goal, inUnitToStep, type WeightUnit } from "@fit/shared";

// A weekly change of this % of the weight, in the unit to a tenth: "0.9"
const inUnit = (percent: number, weightKg: number, unit: WeightUnit) =>
  inUnitToStep((Math.abs(percent) * weightKg) / 100, unit, 0.1).toLocaleString();

// The Goal's Target Rate on Profile, under the Goal (spec #226 story 18): as % of body weight a week and in the user's
// unit at their weight. "Lose 0.5–1% a week: 0.9–1.8 lb at your weight"
export function targetRateLine(goal: Goal, weightKg: number, unit: WeightUnit) {
  const { min, max } = TARGET_RATES[goal];
  if (min === -max) {
    return `Hold steady within ±${max}% a week: ±${inUnit(max, weightKg, unit)} ${unit} at your weight`;
  }
  const [near, far] = Math.abs(min) < Math.abs(max) ? [min, max] : [max, min];
  const verb = near < 0 ? "Lose" : "Gain";
  const range = (value: (percent: number) => string) => `${value(near)}–${value(far)}`;
  return `${verb} ${range((percent) => String(Math.abs(percent)))}% a week: ${range((percent) => inUnit(percent, weightKg, unit))} ${unit} at your weight`;
}
