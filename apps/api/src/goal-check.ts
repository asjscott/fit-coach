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
  weightTrend,
} from "@fit/engines";
import { DEFAULT_WEIGHT_UNIT, type GoalCheck, type TrendWeighIn, type WeightTrend } from "@fit/shared";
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
  const readings = (of: (weighIn: TrendWeighIn) => number | undefined) =>
    weighIns.flatMap((weighIn) => {
      const value = of(weighIn);
      return value === undefined ? [] : [{ date: weighIn.date, value }];
    });
  return goalCheck({
    goal,
    rate: goalRate(weighIns, latest.date),
    waist: measureChange(
      readings(({ waistCm }) => waistCm),
      latest.date,
      WAIST_STEADY_CM,
    ),
    bodyFat: measureChange(
      readings(({ bodyFatPercent }) => bodyFatPercent),
      latest.date,
      BODY_FAT_STEADY,
    ),
    strength: strengthSignal(workouts, {
      latestDate: latest.date,
      deloadWeeks: blocksUntil(assessments, new Date(), timeZone).deloadWeeks,
      timeZone,
    }),
    unit: user.unit ?? DEFAULT_WEIGHT_UNIT,
  });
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
