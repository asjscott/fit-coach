import { bodyFatWords, strengthWords, waistWords } from "@fit/engines";
import type { GoalCheck, TargetRate, WeightUnit } from "@fit/shared";
import { sign } from "../../utils/signed";
import { targetRateEnds } from "../user/target-rate";

// A percentage to a tenth, or a hundredth where it has one, signed with a real minus: "−0.7", "+0.05", "0.0"
export function percent(value: number) {
  const size = Math.abs(value);
  const digits = size.toFixed(2).endsWith("0") ? size.toFixed(1) : size.toFixed(2);
  return `${sign(value)}${digits}`;
}

// The Target Rate as an aim: its end nearer zero first ("aim −0.5 to −1.0%"), or a steady band as "within ±0.25%"
function aim(targetRate: TargetRate) {
  const ends = targetRateEnds(targetRate);
  if ("steady" in ends) return `aim within ±${percent(ends.steady).slice(1)}%`;
  return `aim ${percent(ends.near)} to ${percent(ends.far)}%`;
}

// Whether the verdict's wording names a signal: by its words ("Waist down 1.5 cm"), or a steady measure by its name
// ("Waist and strength not moving yet")
function names(wording: string, words: string) {
  const steady = words.match(/^(.+) steady$/);
  return wording.includes(words) || (!!steady && wording.includes(steady[1]!));
}

// The Goal Check card at the top of Progress (spec #226 stories 22 and 37): the verdict's wording and the rate against the
// Target Rate ("−0.7% a week · aim −0.5 to −1.0%"), the Waist, Body Fat and strength signals that apply to the Goal and
// that the wording doesn't already name, the Waist in the user's unit, and how far away the Goal Weight is when there's an estimate (story 58); without a verdict,
// no verdict and what's missing in its place
export function goalCheckView(
  check: GoalCheck,
  unit: WeightUnit,
): { verdict: string | null; onTrack: boolean; detail: string; signals: string[]; goalWeight?: string } {
  if (check.state === "missing_week") return { verdict: null, onTrack: false, detail: check.wording, signals: [] };
  const { waist, bodyFat, strength } = check;
  return {
    verdict: check.wording,
    onTrack: check.verdict === "on_track",
    detail: `${percent(check.percentPerWeek)}% a week · ${aim(check.targetRate)}`,
    signals: [
      ...(waist ? [waistWords(waist, unit)] : []),
      ...(bodyFat ? [bodyFatWords(bodyFat)] : []),
      ...(strength ? [strengthWords(strength)] : []),
    ].filter((words) => !names(check.wording, words)),
    ...(check.goalWeight && { goalWeight: check.goalWeight.line }),
  };
}
