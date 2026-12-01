import { assessmentsTesting, blocksUntil, strengthMeasure, strengthPoints, workingLevelLine } from "@fit/engines";
import type { StrengthGraph } from "@fit/shared";
import { findAssessments } from "./assessments";
import { findUser } from "./users";
import { findWorkingLevelMoves } from "./working-level-log";
import { findWorkoutsWith } from "./workouts";

// One Exercise's strength graph, or null for one with no graph (a carry, a Recovery Exercise, an unknown slug). Blocks
// and deload weeks are the user's, from every Assessment; the markers are the Assessments that tested this Exercise
export async function strengthGraph(clerkUserId: string, slug: string): Promise<StrengthGraph | null> {
  const measure = strengthMeasure(slug);
  if (!measure) return null;
  const [workouts, moves, user, assessments] = await Promise.all([
    findWorkoutsWith(clerkUserId, slug),
    findWorkingLevelMoves(clerkUserId, slug),
    findUser(clerkUserId),
    findAssessments(clerkUserId),
  ]);
  const timeZone = user?.timeZone ?? "UTC";
  return {
    slug,
    measure,
    points: strengthPoints(workouts, slug, measure),
    workingLevel: workingLevelLine(moves, measure, timeZone),
    ...blocksUntil(assessments, new Date(), timeZone),
    assessments: assessmentsTesting(assessments, slug),
  };
}
