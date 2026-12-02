import type { Goal, GoalCheck, GoalVerdict, TargetBand, WeighIn } from "@fit/shared";
import { TARGET_RATES } from "./daily-targets";
import { daysFrom, mondayOfDate } from "./local-dates";

// How far back the rate is fitted, up to and including the latest Weigh-in's day (ADR 0011)
export const GOAL_RATE_DAYS = 28;
// How many weeks, ending with the latest Weigh-in's, each need a Weigh-in for a verdict (ADR 0011)
export const GOAL_CHECK_WEEKS = 3;

// The user's weekly weight change as a % of their weight, to a hundredth, or the earliest week that stops it being
// worked out
export type GoalRate = { percentPerWeek: number } | { missingWeek: string };

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

// The least-squares line through the Weigh-ins in the 28 days up to and including latestDate, as its slope in kg a day
// and its mean point. Null under 2 days apart, where there's no line to fit
function fit(weighIns: readonly WeighIn[], latestDate: string) {
  const first = daysFrom(latestDate, 1 - GOAL_RATE_DAYS);
  const inWindow = weighIns.filter(({ date }) => date >= first && date <= latestDate);
  const xs = inWindow.map(({ date }) => dayNumber(date));
  const ys = inWindow.map(({ kg }) => kg);
  if (new Set(xs).size < 2) return null;
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [meanX, meanY] = [mean(xs), mean(ys)];
  const sxy = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i]! - meanY), 0);
  const sxx = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const firstDate = inWindow.map(({ date }) => date).sort()[0]!;
  return { kgPerDay: sxy / sxx, meanDay: meanX, meanKg: meanY, firstDate };
}

// The user's rate (spec #226 stories 20 to 23, ADR 0011): the slope of a straight line fitted through every Weigh-in in
// the 28 days up to and including latestDate, the latest Weigh-in's, as % of their mean weight per 7 days. Only when
// each of the last 3 Monday-to-Sunday weeks, ending with latestDate's, has a Weigh-in; otherwise the earliest that has
// none
export function goalRate(weighIns: readonly WeighIn[], latestDate: string): GoalRate {
  const weeksWith = new Set(weighIns.filter(({ date }) => date <= latestDate).map(({ date }) => mondayOfDate(date)));
  const latestWeek = mondayOfDate(latestDate);
  const weeks = Array.from({ length: GOAL_CHECK_WEEKS }, (_, i) =>
    daysFrom(latestWeek, -7 * (GOAL_CHECK_WEEKS - 1 - i)),
  );
  const missingWeek = weeks.find((week) => !weeksWith.has(week));
  if (missingWeek) return { missingWeek };

  // 3 weeks with a Weigh-in are at least 2 days apart, so there's always a line
  const line = fit(weighIns, latestDate)!;
  return { percentPerWeek: Math.round(((line.kgPerDay * 7) / line.meanKg) * 10_000) / 100 };
}

const toGram = (kg: number) => Math.round(kg * 1000) / 1000;

// The Target Rate drawn on the weight chart (spec #226 story 11): over the 28 days up to latestDate, the latest
// Weigh-in's, from the first Weigh-in in them, starting where the line the rate is fitted with is that day, sloping at the
// Goal's Target Rate's two ends as kg a week of that weight. From the first Weigh-in rather than the 28 days' first day,
// so a line fitted through a few days is never stretched back over weeks with no Weigh-in (ADR 0011). Drawn whether or
// not a week was missed; null with no line, under 2 days' Weigh-ins in the 28 days
export function targetBand(weighIns: readonly WeighIn[], latestDate: string, goal: Goal): TargetBand | null {
  const line = fit(weighIns, latestDate);
  if (!line) return null;
  const from = line.firstDate;
  const kg = line.meanKg + line.kgPerDay * (dayNumber(from) - line.meanDay);
  const { min, max } = TARGET_RATES[goal];
  return { from, kg: toGram(kg), kgPerWeek: { min: toGram((kg * min) / 100), max: toGram((kg * max) / 100) } };
}

// What the Goal Check is worked out from. Later signals (waist, body fat, strength, Goal Weight) join it as they come
export type GoalCheckInput = { goal: Goal; rate: GoalRate };

const WORDING: Record<GoalVerdict, string> = {
  on_track: "On track",
  slower: "Slower than planned",
  faster: "Faster than planned",
  wrong_way: "Going the wrong way",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "16 Nov"
const dayMonth = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

// The weight rate against the Target Rate (spec #226 stories 26 to 28): on track within it, both ends included. Recomp
// and athletic aim to hold steady, so out of it either way is the wrong way. Lose_fat and build_muscle are faster past
// its far end, the wrong way when going the other way beyond the steady band (±0.25%), and slower between
function weightVerdict(goal: Goal, percentPerWeek: number): GoalVerdict {
  const { min, max } = TARGET_RATES[goal];
  if (percentPerWeek >= min && percentPerWeek <= max) return "on_track";
  const steady = TARGET_RATES.recomp;
  if (min === steady.min && max === steady.max) return "wrong_way";
  // +1 for gaining, −1 for losing
  const way = Math.sign(min + max);
  const far = way > 0 ? max : min;
  if (percentPerWeek * way > far * way) return "faster";
  return percentPerWeek * way < -steady.max ? "wrong_way" : "slower";
}

// The Goal Check (spec #226 stories 22, 26 to 28 and 37, ADR 0011): the verdict on the weight rate and its wording, or,
// while a week has no Weigh-in, the earliest such week and what to do. Recomp and athletic say which way weight is
// going, as holding it steady is their aim
export function goalCheck({ goal, rate }: GoalCheckInput): GoalCheck {
  const targetRate = TARGET_RATES[goal];
  if ("missingWeek" in rate) {
    return {
      state: "missing_week",
      week: rate.missingWeek,
      wording: `Weigh in every week to see if you're on track: none in the week of ${dayMonth(rate.missingWeek)}`,
      targetRate,
    };
  }

  const { percentPerWeek } = rate;
  const verdict = weightVerdict(goal, percentPerWeek);
  const holdsSteady = goal === "recomp" || goal === "athletic";
  const wording = !holdsSteady
    ? WORDING[verdict]
    : verdict === "on_track"
      ? `${WORDING.on_track}: weight steady`
      : `${WORDING.wrong_way}: ${percentPerWeek > 0 ? "gaining" : "losing"} ${Math.abs(percentPerWeek)}% a week`;
  return { state: "verdict", verdict, wording, percentPerWeek, targetRate };
}
