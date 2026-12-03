import type { Goal, GoalCheck, GoalVerdict, WeekKcal, WeightUnit } from "@fit/shared";
import { kcalAtPercent, KCAL_PERCENT_BOUNDS, KCAL_STEP, TARGET_RATES } from "./daily-targets";
import { bodyFatWords, GOAL_CHECK_WEEKS, waistWords, weightVerdict } from "./goal-check";

// A Week Summary's week, as the advice reads it: its Goal Check as of its Sunday (null with no Weigh-in by then), its
// kcal, absent with no food logged, and the Goal it was judged against, the context's when absent
export type OffTrackWeek = { monday: string; goalCheck: GoalCheck | null; kcal?: WeekKcal; goal?: Goal };

// What else the advice is worked out from: the Goal, the kcal as a percentage of maintenance now, Measured TDEE's
// starting kcal while the targets start from it (absent on the Activity Level's estimate), the Monday of the latest
// Week Summary whose offer the user answered, the Monday of the first week judged against the Goal since its latest
// change (absent with none), and the unit weights are said in
export type OffTrackContext = {
  goal: Goal;
  kcalPercent: number;
  startingKcal?: number;
  lastAnswered?: string;
  goalFrom?: string;
  unit: WeightUnit;
};

// What the Coach says about 3 weeks off track: an offer to move the calories a step, or a line on why not
export type OffTrackAdvice =
  | {
      kind: "offer";
      offer: "kcal_down" | "kcal_up";
      kcalPercent: { from: number; to: number };
      kcal: number;
      line: string;
    }
  | { kind: "line"; line: string };

// Food logged on at least this share of the 3 weeks' days, and kcal in range on average in at least this many of them,
// before the Coach blames the plan rather than the food (stories 42, 45 and 46)
const LOGGED_SHARE = 0.8;
const WEEKS_IN_RANGE = 2;

const kcalWords = (kcal: number) => kcal.toLocaleString("en");
const line = (text: string): OffTrackAdvice => ({ kind: "line", line: text });

// How the weight went: "lost slower than planned", "gained weight"
function trendWords(goal: Goal, verdict: GoalVerdict, percentPerWeek: number) {
  if (verdict === "wrong_way") return `${percentPerWeek > 0 ? "gained" : "lost"} weight`;
  return `${goal === "lose_fat" ? "lost" : "gained"} ${verdict === "slower" ? "slower" : "faster"} than planned`;
}

// "Waist up 1 cm and Body Fat up 1.2% over 4 weeks with weight steady: …" (story 47). Calories aren't the fix for it
function measuresLine({ waist, bodyFat }: GoalCheck & { state: "verdict" }, unit: WeightUnit) {
  const up = [
    ...(waist?.direction === "up" ? [waistWords(waist, unit)] : []),
    ...(bodyFat?.direction === "up" ? [bodyFatWords(bodyFat)] : []),
  ].join(" and ");
  return `${up} over 4 weeks with weight steady: keep protein in range and the Workouts coming.`;
}

// The weight-rate verdict, going the wrong way told apart by direction: gaining and losing aren't the same verdict
function offTrackWay(goal: Goal, percentPerWeek: number) {
  const verdict = weightVerdict(goal, percentPerWeek);
  return verdict === "wrong_way" ? `${verdict} ${Math.sign(percentPerWeek)}` : verdict;
}

// The Coach's advice on a Week Summary (spec #226 stories 41 to 55, ADR 0011), from the 3 weeks ending with its week,
// oldest first. Only when each has the same off-track weight-rate verdict, each judged against its own week's Goal as
// its Week Summary shows it, going the same way; null otherwise. A change of Goal starts a new count: nothing while any
// of them is before the first week of the Goal (story 55). No offer while any is before or in the week of the latest
// answered one (stories 49 and 54), but the Coach's line still shows
export function offTrackAdvice(allWeeks: readonly OffTrackWeek[], context: OffTrackContext): OffTrackAdvice | null {
  const { goal, kcalPercent, startingKcal, lastAnswered, goalFrom } = context;
  const weeks = allWeeks.slice(-GOAL_CHECK_WEEKS);
  if (weeks.length < GOAL_CHECK_WEEKS) return null;
  if (goalFrom && weeks.some(({ monday }) => monday < goalFrom)) return null;
  const waiting = weeks.some(({ monday }) => lastAnswered && monday <= lastAnswered);
  const checks = weeks.map(({ goalCheck }) => (goalCheck?.state === "verdict" ? goalCheck : null));
  if (checks.some((check) => check === null)) return null;
  const rates = checks.map((check) => check!.percentPerWeek);
  const ways = weeks.map((week, i) => offTrackWay(week.goal ?? goal, rates[i]!));
  if (new Set(ways).size > 1) return null;
  const verdict = weightVerdict(goal, rates.at(-1)!);
  if (verdict === "on_track") {
    // Recomp and athletic going the wrong way with weight steady: the Waist or Body Fat is going up
    const measuresUp = checks.every((check) => check!.verdict === "wrong_way");
    return measuresUp ? line(measuresLine(checks.at(-1)!, context.unit)) : null;
  }

  const days = weeks.length * 7;
  const logged = weeks.flatMap(({ kcal }) => kcal?.days ?? []);
  if (logged.length < LOGGED_SHARE * days) return line("Log more of your food so the Coach can tell why.");
  const inRange = weeks.filter(({ kcal }) => kcal?.state === "in").length;
  if (inRange < WEEKS_IN_RANGE) {
    const over = logged.filter(({ state }) => state === "over").length;
    const under = logged.filter(({ state }) => state === "below").length;
    const [way, n] = over >= under ? ["over", over] : ["under", under];
    return line(`You were ${way} your calories on ${n} days in ${days}. The plan holds; the food is where to look.`);
  }
  if (startingKcal === undefined)
    return line("Your Daily Targets will correct themselves once there's 4 weeks of data.");
  // The line at a bound stands in for the offer, so it waits with it
  if (waiting) return null;

  // Gaining faster than the Target Rate's top end lowers the calories; anything else off track raises them
  const latest = rates.at(-1)!;
  const down = latest > TARGET_RATES[goal].max;
  const to = kcalPercent + (down ? -KCAL_STEP : KCAL_STEP);
  const bounds = KCAL_PERCENT_BOUNDS[goal];
  if (to < bounds.min || to > bounds.max) {
    const end = down ? "low" : "high";
    return line(`Your calories are at ${kcalPercent}% of maintenance, as ${end} as the Coach sets them for your Goal.`);
  }
  // The daily target it would set from tomorrow, on today's starting kcal, so it isn't read against the week's burn
  const kcal = kcalAtPercent(startingKcal, to);
  const ask = `${down ? "Lower" : "Raise"} your target by ${KCAL_STEP}%, to ${kcalWords(kcal)} kcal a day from tomorrow?`;
  return {
    kind: "offer",
    offer: down ? "kcal_down" : "kcal_up",
    kcalPercent: { from: kcalPercent, to },
    kcal,
    line: `You've hit your calories and ${trendWords(goal, verdict, latest)} for 3 weeks. ${ask}`,
  };
}
