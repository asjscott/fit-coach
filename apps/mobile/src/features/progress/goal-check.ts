import type { GoalCheck, TargetRate } from "@fit/shared";

// A percentage to a tenth, or a hundredth where it has one, signed with a real minus: "−0.7", "+0.05", "0.0"
export function percent(value: number) {
  const size = Math.abs(value);
  const digits = size.toFixed(2).endsWith("0") ? size.toFixed(1) : size.toFixed(2);
  return `${value < 0 ? "−" : value > 0 ? "+" : ""}${digits}`;
}

// The Target Rate as an aim: its end nearer zero first ("aim −0.5 to −1.0%"), or a steady band as "within ±0.25%"
function aim({ min, max }: TargetRate) {
  if (min === -max) return `aim within ±${percent(max).slice(1)}%`;
  const [near, far] = Math.abs(min) < Math.abs(max) ? [min, max] : [max, min];
  return `aim ${percent(near)} to ${percent(far)}%`;
}

// The Goal Check card at the top of Progress (spec #226 stories 22 and 37): the verdict's wording and the rate against the
// Target Rate ("−0.7% a week · aim −0.5 to −1.0%"), and how far away the Goal Weight is when there's an estimate
// (story 58); without a verdict, no verdict and what's missing in its place
export function goalCheckView(check: GoalCheck): {
  verdict: string | null;
  onTrack: boolean;
  detail: string;
  goalWeight?: string;
} {
  if (check.state === "missing_week") return { verdict: null, onTrack: false, detail: check.wording };
  return {
    verdict: check.wording,
    onTrack: check.verdict === "on_track",
    detail: `${percent(check.percentPerWeek)}% a week · ${aim(check.targetRate)}`,
    ...(check.goalWeight && { goalWeight: check.goalWeight.line }),
  };
}
