import {
  bodyWeightInUnit,
  type Goal,
  type GoalCheck,
  type GoalVerdict,
  hasGoalWeight,
  type MeasureChange,
  type StrengthSignal,
  type TargetBand,
  type TrendWeighIn,
  waistInUnit,
  waistUnitOf,
  type WeighIn,
  type WeightUnit,
} from "@fit/shared";
import { TARGET_RATES } from "./daily-targets";
import { daysFrom, mondayOfDate } from "./local-dates";
import { weeklyAverages } from "./weekly-averages";

// How far back the rate is fitted, up to and including the latest Weigh-in's day (ADR 0011)
export const GOAL_RATE_DAYS = 28;
// How many weeks, ending with the latest Weigh-in's, each need a Weigh-in for a verdict (ADR 0011)
export const GOAL_CHECK_WEEKS = 3;

// The Mondays of the 3 weeks a verdict needs a Weigh-in in, and the advice on being off track reads, oldest first,
// ending with `monday`'s week (ADR 0011)
export const goalCheckWeeks = (monday: string) =>
  Array.from({ length: GOAL_CHECK_WEEKS }, (_, i) => daysFrom(monday, -7 * (GOAL_CHECK_WEEKS - 1 - i)));

// The user's weekly weight change as a % of their weight, to a hundredth, or why it can't be worked out: the earliest
// week with no Weigh-in, how many weeks a new account has weighed in so far, or the last Weigh-in once they stopped
export type GoalRate =
  { percentPerWeek: number } | { missingWeek: string } | { weeksSoFar: number } | { noneSince: string };

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

// A reading on a day: a Weigh-in's kg, a Waist's cm or a Body Fat %
type Reading = { date: string; value: number };

// The least-squares line through the readings in the 28 days up to and including latestDate, as its slope a day, its
// mean point and its first and last dates. Null under 2 days apart, where there's no line to fit
function fitLine(readings: readonly Reading[], latestDate: string) {
  const first = daysFrom(latestDate, 1 - GOAL_RATE_DAYS);
  const inWindow = readings.filter(({ date }) => date >= first && date <= latestDate);
  const xs = inWindow.map(({ date }) => dayNumber(date));
  const ys = inWindow.map(({ value }) => value);
  if (new Set(xs).size < 2) return null;
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [meanX, meanY] = [mean(xs), mean(ys)];
  const sxy = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i]! - meanY), 0);
  const sxx = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const dates = inWindow.map(({ date }) => date).sort();
  return { perDay: sxy / sxx, meanDay: meanX, mean: meanY, firstDate: dates[0]!, lastDate: dates.at(-1)! };
}

// The same line through Weigh-ins, in kg
function fit(weighIns: readonly WeighIn[], latestDate: string) {
  const line = fitLine(
    weighIns.map(({ date, kg }) => ({ date, value: kg })),
    latestDate,
  );
  return line && { kgPerDay: line.perDay, meanDay: line.meanDay, meanKg: line.mean };
}

// The user's rate (spec #226 stories 20 to 23, ADR 0011): the slope of a straight line fitted through every Weigh-in in
// the 28 days up to and including latestDate, the latest Weigh-in's, as % of their mean weight per 7 days. Only when
// each of the last 3 Monday-to-Sunday weeks, ending with latestDate's, has a Weigh-in; otherwise the earliest that has
// none. Two cases say more than that week: with no Weigh-in in today's week or the one before, the last Weigh-in's
// date, as a gap in an old window isn't what to fix; and while the first Weigh-in is under 3 weeks old with none
// missed since, how many weeks have one, as the weeks before the account can't (7 Dec manual checks)
export function goalRate(weighIns: readonly WeighIn[], latestDate: string, today = latestDate): GoalRate {
  const upTo = weighIns.filter(({ date }) => date <= latestDate);
  const last = upTo.reduce<string | undefined>(
    (latest, { date }) => (!latest || date > latest ? date : latest),
    undefined,
  );
  if (last && mondayOfDate(last) < daysFrom(mondayOfDate(today), -7)) return { noneSince: last };

  const weeksWith = new Set(upTo.map(({ date }) => mondayOfDate(date)));
  const weeks = goalCheckWeeks(mondayOfDate(latestDate));
  const firstWeek = [...weeksWith].sort()[0];
  const sinceFirst = firstWeek ? weeks.filter((week) => week >= firstWeek) : [];
  if (firstWeek && firstWeek > weeks[0]! && sinceFirst.every((week) => weeksWith.has(week))) {
    return { weeksSoFar: sinceFirst.length };
  }
  const missingWeek = weeks.find((week) => !weeksWith.has(week));
  if (missingWeek) return { missingWeek };

  // 3 weeks with a Weigh-in are at least 2 days apart, so there's always a line
  const line = fit(weighIns, latestDate)!;
  return { percentPerWeek: Math.round(((line.kgPerDay * 7) / line.meanKg) * 10_000) / 100 };
}

// Under this much change in Waist over the 28 days is steady, tape noise rather than progress (spec #226 story 24)
export const WAIST_STEADY_CM = 0.5;
// Under this many points of Body Fat over the 28 days is steady, a smart scale's hydration swings (story 25)
export const BODY_FAT_STEADY = 1;
// The fewest days between the first and last readings a Waist or Body Fat change needs
const MEASURE_SPAN_DAYS = 14;

// The two measures entered, optionally, with a Weigh-in (spec #226 stories 5 and 7), and under how much change over the
// 28 days each is steady
export type Measure = "waist" | "bodyFat";
export const MEASURE_STEADY: Record<Measure, number> = { waist: WAIST_STEADY_CM, bodyFat: BODY_FAT_STEADY };

// A measure's readings: the Weigh-ins it was entered with, each as its date and value as stored
export function measureReadings(weighIns: readonly TrendWeighIn[], measure: Measure): Reading[] {
  return weighIns.flatMap(({ date, waistCm, bodyFatPercent }) => {
    const value = measure === "waist" ? waistCm : bodyFatPercent;
    return value === undefined ? [] : [{ date, value }];
  });
}

// A Waist or Body Fat change (spec #226 stories 24 and 25, ADR 0011): a line fitted through the readings in the 28 days
// up to and including latestDate, the latest Weigh-in's, as its change over the 28 days; steady under `steady` either
// way. Null without 2 readings in them at least 14 days apart
export function measureChange(readings: readonly Reading[], latestDate: string, steady: number): MeasureChange | null {
  const line = fitLine(readings, latestDate);
  if (!line || dayNumber(line.lastDate) - dayNumber(line.firstDate) < MEASURE_SPAN_DAYS) return null;
  const change = Math.round(line.perDay * GOAL_RATE_DAYS * 100) / 100;
  const direction = Math.abs(change) < steady ? "steady" : change > 0 ? "up" : "down";
  return { direction, change };
}

const toGram = (kg: number) => Math.round(kg * 1000) / 1000;

// The Target Rate drawn on the weight chart (spec #226 story 11, ADR 0011): from 28 days before latestDate, the latest
// Weigh-in's, starting where the line the rate is fitted with is that day, sloping at the Goal's Target Rate's two ends
// as kg a week of that weight. Drawn whether or not a week was missed; null with no line, under 2 days' Weigh-ins in
// the 28 days
export function targetBand(weighIns: readonly WeighIn[], latestDate: string, goal: Goal): TargetBand | null {
  const line = fit(weighIns, latestDate);
  if (!line) return null;
  const from = daysFrom(latestDate, -GOAL_RATE_DAYS);
  const kg = line.meanKg + line.kgPerDay * (dayNumber(from) - line.meanDay);
  const { min, max } = TARGET_RATES[goal];
  return { from, kg: toGram(kg), kgPerWeek: { min: toGram((kg * min) / 100), max: toGram((kg * max) / 100) } };
}

// What the Goal Check is worked out from: the Goal and the weight rate, with the Waist and Body Fat changes (null
// without enough readings) and the strength signal where there are any, and the unit the Waist is written in (cm with
// kg, the default, inches with lb), with the Goal Weight and the latest week's average weight it's estimated from
export type GoalCheckInput = {
  goal: Goal;
  rate: GoalRate;
  waist?: MeasureChange | null;
  bodyFat?: MeasureChange | null;
  strength?: StrengthSignal | null;
  unit?: WeightUnit;
  goalWeightKg?: number;
  latestAverageKg?: number;
};

// The slowest rate, as % a week either way, a Goal Weight estimate is given at (spec #226 story 58)
const GOAL_WEIGHT_MIN_RATE = 0.1;

type GoalWeightEstimate = NonNullable<Extract<GoalCheck, { state: "verdict" }>["goalWeight"]>;

// How far away the Goal Weight is at this rate (spec #226 story 58): from the latest week's average, in whole weeks,
// at least 1. Only for lose_fat and build_muscle; none going the wrong way, heading away from it, already past it, or
// under 0.1% a week
function goalWeightEstimate(
  { goal, goalWeightKg, latestAverageKg, unit = "kg" }: GoalCheckInput,
  percentPerWeek: number,
  verdict: GoalVerdict,
): { goalWeight?: GoalWeightEstimate } {
  if (!hasGoalWeight(goal) || goalWeightKg === undefined || latestAverageKg === undefined) return {};
  if (verdict === "wrong_way") return {};
  const togo = goalWeightKg - latestAverageKg;
  if (Math.abs(percentPerWeek) < GOAL_WEIGHT_MIN_RATE || Math.sign(togo) !== Math.sign(percentPerWeek)) return {};
  const weeks = Math.max(1, Math.round((togo * 100) / (latestAverageKg * percentPerWeek)));
  const to = `${bodyWeightInUnit(goalWeightKg, unit)} ${unit}`;
  return {
    goalWeight: { kg: goalWeightKg, weeks, line: `About ${weeks} week${weeks === 1 ? "" : "s"} to ${to} at this rate` },
  };
}

// How each verdict reads (spec #226 story 26), on Progress and the Week Summary
export const GOAL_VERDICT_WORDS: Record<GoalVerdict, string> = {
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
// its far end, the wrong way when going the other way beyond the steady band (±0.25%), and slower between. It's the
// Goal Check's verdict for lose_fat and build_muscle; for recomp and athletic, a Waist or Body Fat going up can make an
// on-track weight rate the wrong way
export function weightVerdict(goal: Goal, percentPerWeek: number): GoalVerdict {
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

const tenth = (value: number) => Math.round(value * 10) / 10;
// "+0.3", "−0.05", with a real minus
const signed = (value: number) => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value)}`;

// A measure's change as the Goal Check, its card and the Coach's line say it: "Waist down 1.5 cm", "Body Fat steady"
const measureWords = (name: string, { direction }: MeasureChange, amount: string) =>
  direction === "steady" ? `${name} steady` : `${name} ${direction} ${amount}`;
export const waistWords = (change: MeasureChange, unit: WeightUnit) =>
  measureWords("Waist", change, `${waistInUnit(Math.abs(change.change), unit)} ${waistUnitOf(unit)}`);
export const bodyFatWords = (change: MeasureChange) =>
  measureWords("Body Fat", change, `${tenth(Math.abs(change.change))}%`);
// "7 of 9 Exercises up, 1 down"
export const strengthWords = ({ up, down, compared }: StrengthSignal) =>
  `${up} of ${compared} Exercises up${down ? `, ${down} down` : ""}`;

// " and " before the last: "waist and strength"
const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

type Signals = { waist?: MeasureChange; bodyFat?: MeasureChange; strength?: StrengthSignal };

// Recomp and athletic with weight in the band (spec #226 stories 31 to 34): the wrong way when the Waist or Body Fat is
// going up and the other isn't going down; otherwise on track, naming what improved (both measures when they disagree),
// or what isn't moving yet. Athletic leads with strength, which is what it's for
function steadyWeightCheck(
  goal: "recomp" | "athletic",
  { waist, bodyFat, strength }: Signals,
  unit: WeightUnit,
): { verdict: GoalVerdict; wording: string } {
  const measures = [
    ...(waist ? [{ direction: waist.direction, words: waistWords(waist, unit), name: "Waist" }] : []),
    ...(bodyFat ? [{ direction: bodyFat.direction, words: bodyFatWords(bodyFat), name: "Body Fat" }] : []),
  ];
  const goingUp = measures.filter(({ direction }) => direction === "up");
  const disagree = goingUp.length > 0 && measures.some(({ direction }) => direction === "down");
  if (goingUp.length > 0 && !disagree) {
    return {
      verdict: "wrong_way",
      wording: `${GOAL_VERDICT_WORDS.wrong_way}: weight steady, but ${listed(goingUp.map(({ words }) => words))}`,
    };
  }

  const strengthFirst = goal === "athletic";
  const named = measures.filter(({ direction }) => disagree || direction === "down").map(({ words }) => words);
  const improved = strength && strength.up > strength.down ? [strengthWords(strength)] : [];
  if (named.length === 0 && improved.length === 0) {
    const names = measures.map(({ name }) => name);
    const still = !strength ? names : strengthFirst ? ["strength", ...names] : [...names, "strength"];
    return {
      verdict: "on_track",
      wording: `${GOAL_VERDICT_WORDS.on_track}: weight steady, ${listed(still.length ? still : ["Waist", "strength"])} not moving yet`,
    };
  }
  const parts = strengthFirst ? [...improved, "weight steady", ...named] : ["weight steady", ...named, ...improved];
  return { verdict: "on_track", wording: `${GOAL_VERDICT_WORDS.on_track}: ${parts.join(", ")}` };
}

// The Goal Check (spec #226 stories 22 and 26 to 37, ADR 0011): the verdict and its wording, or, while a week has no
// Weigh-in, the earliest such week and what to do. Lose_fat and build_muscle are judged on the weight rate alone,
// build_muscle with the strength signal beside it; Body Fat is charted for them but not judged. Recomp and athletic say
// which way weight is going when it leaves the band, and with it steady are judged on the Waist and Body Fat. The
// signals that apply to the Goal come with it, the strength signal only once an Exercise was compared, and for lose_fat
// and build_muscle the Goal Weight estimate
export function goalCheck(input: GoalCheckInput): GoalCheck {
  const { goal, rate, waist, bodyFat, strength, unit = "kg" } = input;
  const targetRate = TARGET_RATES[goal];
  if ("missingWeek" in rate) {
    return {
      state: "missing_week",
      week: rate.missingWeek,
      wording: `Weigh in every week to see if you're on track: none in the week of ${dayMonth(rate.missingWeek)}`,
      targetRate,
    };
  }
  if ("weeksSoFar" in rate) {
    return {
      state: "missing_week",
      wording: `Weigh in each week for ${GOAL_CHECK_WEEKS} weeks to see if you're on track (${rate.weeksSoFar} of ${GOAL_CHECK_WEEKS} so far)`,
      targetRate,
    };
  }
  if ("noneSince" in rate) {
    return {
      state: "missing_week",
      wording: `No Weigh-in since ${dayMonth(rate.noneSince)}: weigh in every week to see if you're on track`,
      targetRate,
    };
  }

  const { percentPerWeek } = rate;
  const weight = weightVerdict(goal, percentPerWeek);
  const estimate = goalWeightEstimate(input, percentPerWeek, weight);
  const base = { state: "verdict" as const, percentPerWeek, targetRate, ...estimate };
  const compared = strength && strength.compared > 0 ? { strength } : {};
  if (goal === "lose_fat") return { ...base, verdict: weight, wording: GOAL_VERDICT_WORDS[weight] };
  if (goal === "build_muscle") {
    const wording = compared.strength
      ? `${GOAL_VERDICT_WORDS[weight]}: ${signed(percentPerWeek)}% a week, ${strengthWords(compared.strength)}`
      : GOAL_VERDICT_WORDS[weight];
    return { ...base, verdict: weight, wording, ...compared };
  }

  const signals: Signals = { ...(waist && { waist }), ...(bodyFat && { bodyFat }), ...compared };
  if (weight !== "on_track") {
    const way = percentPerWeek > 0 ? "gaining" : "losing";
    const wording = `${GOAL_VERDICT_WORDS.wrong_way}: ${way} ${Math.abs(percentPerWeek)}% a week`;
    return { ...base, verdict: weight, wording, ...signals };
  }
  return { ...base, ...steadyWeightCheck(goal, signals, unit), ...signals };
}

// What the Goal Check is worked out from, as the server has it: the Goal, the Weigh-ins, the latest date to judge as of,
// the unit, and the strength signal and Goal Weight when given
export type WeighInsCheck = {
  goal: Goal;
  weighIns: readonly TrendWeighIn[];
  latestDate: string;
  // The user's date now, so Weigh-ins that stopped are said; latestDate when absent
  today?: string;
  unit: WeightUnit;
  strength?: StrengthSignal;
  goalWeightKg?: number;
};

// The Goal Check from the Weigh-ins as of latestDate: the weight rate and the Waist and Body Fat changes, with the
// strength signal, and the Goal Weight estimate from the latest week's average, when given
export function weighInsGoalCheck({
  goal,
  weighIns,
  latestDate,
  today,
  unit,
  strength,
  goalWeightKg,
}: WeighInsCheck): GoalCheck {
  const change = (measure: Measure) =>
    measureChange(measureReadings(weighIns, measure), latestDate, MEASURE_STEADY[measure]);
  return goalCheck({
    goal,
    rate: goalRate(weighIns, latestDate, today),
    waist: change("waist"),
    bodyFat: change("bodyFat"),
    strength,
    unit,
    goalWeightKg,
    latestAverageKg: weeklyAverages(weighIns).at(-1)?.kg,
  });
}

// The Goal Check as of a week (spec #226 stories 36, 38 and 41), judged from the Weigh-ins up to its Sunday as they are
// now, as of the latest of them, so a late one counts and a later one doesn't. With the Waist and Body Fat, which can
// decide a recomp or athletic verdict, but not the strength signal, which only adds to the wording. A week with no
// Weigh-in of its own has no verdict; null with no Weigh-in by then
export function goalCheckAsOf(
  goal: Goal,
  weighIns: readonly TrendWeighIn[],
  sunday: string,
  unit: WeightUnit,
): GoalCheck | null {
  const upTo = weighIns.filter(({ date }) => date <= sunday);
  const latest = upTo.at(-1);
  if (!latest) return null;
  // Judged as of the Sunday when the week has none, so its own week is among those missing one
  const latestDate = mondayOfDate(latest.date) === mondayOfDate(sunday) ? latest.date : sunday;
  return weighInsGoalCheck({ goal, weighIns: upTo, latestDate, today: sunday, unit });
}

// The offer to switch the Goal to recomp once a week's average weight reaches the Goal Weight (spec #226 story 60): at
// or under it losing fat, at or over it building muscle. Undefined for the other Goals, without a Goal Weight, or for a
// week with no Weigh-in
export function goalWeightReached(
  goal: Goal,
  goalWeightKg: number | undefined,
  weekAverageKg: number | undefined,
  unit: WeightUnit,
): { kind: "switch_to_recomp"; line: string } | undefined {
  if (goalWeightKg === undefined || weekAverageKg === undefined || !hasGoalWeight(goal)) return undefined;
  if (goal === "lose_fat" ? weekAverageKg > goalWeightKg : weekAverageKg < goalWeightKg) return undefined;
  return {
    kind: "switch_to_recomp",
    line: `You've reached ${bodyWeightInUnit(goalWeightKg, unit)} ${unit}. Switch your Goal to recomp?`,
  };
}
