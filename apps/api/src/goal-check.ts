import {
  blocksUntil,
  daysFrom,
  GOAL_RATE_DAYS,
  localDateOf,
  startOfLocalDate,
  strengthSignal,
  targetBand,
  weighInsGoalCheck,
  weightTrend,
} from "@fit/engines";
import type { GoalCheck, WeightTrend } from "@fit/shared";
import { findAssessments } from "./assessments";
import { findUser, unitOf } from "./users";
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
  return weighInsGoalCheck({
    goal,
    weighIns,
    latestDate: latest.date,
    today: localDateOf(new Date(), timeZone),
    unit: unitOf(user),
    strength,
    goalWeightKg: user.profile.goalWeightKg,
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
