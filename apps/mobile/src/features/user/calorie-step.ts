import { GOAL_PERCENT } from "@fit/engines";
import type { UserProfile } from "@fit/shared";

// The calorie step the user accepted on a Week Summary, on Profile beside Reset (spec #226 story 53): the kcal's
// percentage of maintenance and the Goal's own. "75% of maintenance, from 80%"; null without one
export function calorieStepLine({ goal, kcalPercent }: Partial<Pick<UserProfile, "goal" | "kcalPercent">>) {
  if (!goal || kcalPercent === undefined) return null;
  return `${kcalPercent}% of maintenance, from ${GOAL_PERCENT[goal]}%`;
}
