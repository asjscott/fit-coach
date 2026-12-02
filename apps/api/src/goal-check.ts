import { goalCheck, goalRate, targetBand, weightTrend } from "@fit/engines";
import type { Goal, GoalCheck, TrendWeighIn, WeightTrend } from "@fit/shared";
import { findUser } from "./users";
import { findWeighIns } from "./weigh-ins";

// The user's Goal Check (spec #226, ADR 0011), worked out live from their Weigh-ins as they are now, so a late or
// replaced one counts. "not-onboarded" without a Goal
export async function findGoalCheck(clerkUserId: string): Promise<GoalCheck | "not-onboarded"> {
  const [user, weighIns] = await Promise.all([findUser(clerkUserId), findWeighIns(clerkUserId)]);
  const goal = user?.onboardedAt ? user.profile?.goal : undefined;
  const latest = weighIns.at(-1);
  // Onboarding keeps the first Weigh-in, so an onboarded user always has one
  if (!goal || !latest) return "not-onboarded";
  return goalCheck({ goal, rate: goalRate(weighIns, latest.date) });
}

// The Goal Check as of a week (spec #226 stories 36 and 38), judged from the Weigh-ins up to its Sunday as they are now,
// as of the latest of them, so a late one counts and a later one doesn't. Null with no Weigh-in by then
export function goalCheckAsOf(goal: Goal, weighIns: readonly TrendWeighIn[], sunday: string): GoalCheck | null {
  const upTo = weighIns.filter(({ date }) => date <= sunday);
  const latest = upTo.at(-1);
  if (!latest) return null;
  return goalCheck({ goal, rate: goalRate(upTo, latest.date) });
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
