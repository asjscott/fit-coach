import { goalCheck, goalRate, targetBand, weightTrend } from "@fit/engines";
import type { GoalCheck, WeightTrend } from "@fit/shared";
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

// The weight trend, with the Goal's Target Rate band from 4 weeks before the latest Weigh-in (spec #226 story 11)
export async function findWeightTrend(clerkUserId: string): Promise<WeightTrend> {
  const [user, weighIns] = await Promise.all([findUser(clerkUserId), findWeighIns(clerkUserId)]);
  const goal = user?.onboardedAt ? user.profile?.goal : undefined;
  const latest = weighIns.at(-1);
  return {
    ...weightTrend(weighIns),
    targetBand: goal && latest ? targetBand(weighIns, latest.date, goal) : null,
  };
}
