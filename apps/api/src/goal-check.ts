import {
  blocksUntil,
  BODY_FAT_STEADY,
  daysFrom,
  GOAL_RATE_DAYS,
  goalCheck,
  goalRate,
  measureChange,
  startOfLocalDate,
  strengthSignal,
  targetBand,
  WAIST_STEADY_CM,
  weeklyAverages,
  weightTrend,
} from "@fit/engines";
import {
  DEFAULT_WEIGHT_UNIT,
  type Goal,
  type GoalCheck,
  type StrengthSignal,
  type TrendWeighIn,
  type WeightTrend,
  type WeightUnit,
} from "@fit/shared";
import { findAssessments } from "./assessments";
import { findUser } from "./users";
import { findWeighIns } from "./weigh-ins";
import { findWorkoutsSince, toWorkout } from "./workouts";

// The user's Goal Check (spec #226, ADR 0011), worked out live from their Weigh-ins and Workouts as they are now, so a
// late or replaced one counts: the weight rate, the Waist and Body Fat changes and the strength signal, all over the
// 28 days up to the latest Weigh-in. "not-onboarded" without a Goal
export async function findGoalCheck(clerkUserId: string): Promise<GoalCheck | "not-onboarded"> {
  const [user, weighIns, assessments] = await Promise.all([
    findUser(clerkUserId),
    findWeighIns(clerkUserId),
    findAssessments(clerkUserId),
  ]);
  const goal = user?.onboardedAt ? user.profile?.goal : undefined;
  const latest = weighIns.at(-1);
  // Onboarding keeps the first Weigh-in, so an onboarded user always has one
  if (!user || !goal || !latest) return "not-onboarded";

  const timeZone = user.timeZone ?? "UTC";
  // The strength signal compares the 28 days up to the latest Weigh-in with the 28 before
  const since = startOfLocalDate(daysFrom(latest.date, 1 - 2 * GOAL_RATE_DAYS), timeZone);
  const workouts = (await findWorkoutsSince(clerkUserId, since)).map(toWorkout);
  const strength = strengthSignal(workouts, {
    latestDate: latest.date,
    deloadWeeks: blocksUntil(assessments, new Date(), timeZone).deloadWeeks,
    timeZone,
  });
  const goalWeight = { goalWeightKg: user.profile.goalWeightKg, latestAverageKg: weeklyAverages(weighIns).at(-1)?.kg };
  return judged(goal, weighIns, latest.date, user.unit ?? DEFAULT_WEIGHT_UNIT, strength, goalWeight);
}

// The Goal Check from these Weigh-ins as of latestDate: the weight rate and the Waist and Body Fat changes, with the
// strength signal and the Goal Weight estimate when given
function judged(
  goal: Goal,
  weighIns: readonly TrendWeighIn[],
  latestDate: string,
  unit: WeightUnit,
  strength?: StrengthSignal,
  goalWeight?: { goalWeightKg?: number; latestAverageKg?: number },
): GoalCheck {
  const readings = (of: (weighIn: TrendWeighIn) => number | undefined) =>
    weighIns.flatMap((weighIn) => {
      const value = of(weighIn);
      return value === undefined ? [] : [{ date: weighIn.date, value }];
    });
  return goalCheck({
    goal,
    rate: goalRate(weighIns, latestDate),
    waist: measureChange(
      readings(({ waistCm }) => waistCm),
      latestDate,
      WAIST_STEADY_CM,
    ),
    bodyFat: measureChange(
      readings(({ bodyFatPercent }) => bodyFatPercent),
      latestDate,
      BODY_FAT_STEADY,
    ),
    strength,
    unit,
    ...goalWeight,
  });
}

// The Goal Check as of a week (spec #226 stories 36 and 38), judged from the Weigh-ins up to its Sunday as they are now,
// as of the latest of them, so a late one counts and a later one doesn't. With the Waist and Body Fat, which can decide
// a recomp or athletic verdict, but not the strength signal, which only adds to the wording. Null with no Weigh-in by
// then
export function goalCheckAsOf(
  goal: Goal,
  weighIns: readonly TrendWeighIn[],
  sunday: string,
  unit: WeightUnit = DEFAULT_WEIGHT_UNIT,
): GoalCheck | null {
  const upTo = weighIns.filter(({ date }) => date <= sunday);
  const latest = upTo.at(-1);
  if (!latest) return null;
  return judged(goal, upTo, latest.date, unit);
}

// The weight trend, with the Goal's Target Rate band over the 4 weeks to the latest Weigh-in (spec #226 story 11)
export async function findWeightTrend(clerkUserId: string): Promise<WeightTrend> {
  const [user, weighIns] = await Promise.all([findUser(clerkUserId), findWeighIns(clerkUserId)]);
  const goal = user?.onboardedAt ? user.profile?.goal : undefined;
  const latest = weighIns.at(-1);
  return {
    ...weightTrend(weighIns),
    targetBand: goal && latest ? targetBand(weighIns, latest.date, goal) : null,
  };
}
