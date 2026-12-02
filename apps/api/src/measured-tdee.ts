import {
  activityLevelEstimate,
  localDateOf,
  measuredTdee,
  measuredTdeeDates,
  stepStartingKcal,
  type TargetsProfile as EngineTargetsProfile,
} from "@fit/engines";
import { type MeasuredTdee, type TargetsStart, UserProfile } from "@fit/shared";
import { db } from "./db";
import { upsertRacing } from "./duplicate-key";
import { findTotals } from "./food-entries";
import type { findUser } from "./users";
import { findWeighIns } from "./weigh-ins";

// The shape of a Measured TDEE document in MongoDB: one per user per week, by its Monday, worked out at the week's
// Weigh-in (ADR 0010). `startingKcal` is what the Daily Targets start from from then on, in place of the Activity
// Level's estimate, moved from `previousStartingKcal` (the week before's, or the estimate) at most 150 kcal towards
// Measured TDEE, or towards the estimate without one. `onEstimate` once it's back on the estimate: the targets then
// follow the estimate as it changes, as they did before Measured TDEE
export type MeasuredTdeeWeek = {
  clerkUserId: string;
  monday: string;
  measuredTdee: MeasuredTdee;
  estimateKcal: number;
  previousStartingKcal: number;
  startingKcal: number;
  onEstimate: boolean;
  updatedAt: Date;
};

const weeks = db.collection<MeasuredTdeeWeek>("measuredTdee");

export async function ensureMeasuredTdeeIndexes() {
  // One per user per week
  await weeks.createIndex({ clerkUserId: 1, monday: 1 }, { unique: true });
}

// What the targets are worked out from. Onboarding requires all but the Activity Level and the fibre target
const TargetsProfile = UserProfile.pick({
  gender: true,
  birthYear: true,
  heightCm: true,
  weightKg: true,
  goal: true,
  activityLevel: true,
  fibreTargetG: true,
  kcalPercent: true,
  kcalPercentFrom: true,
  kcalPercentBefore: true,
  goalWeightKg: true,
});

export type OnboardedDoc = NonNullable<Awaited<ReturnType<typeof findUser>>>;

export const todayOf = (user: OnboardedDoc) => localDateOf(new Date(), user.timeZone ?? "UTC");

// The profile the Daily Targets are worked out from, and the weight, which is the latest Weigh-in's
export function targetsProfileOf(user: OnboardedDoc): { profile: EngineTargetsProfile; weightKg: number } {
  const { weightKg, ...profile } = TargetsProfile.parse(user.profile);
  return { profile, weightKg };
}

const estimateOf = (user: OnboardedDoc) => {
  const { profile, weightKg } = targetsProfileOf(user);
  return activityLevelEstimate(profile, weightKg, todayOf(user));
};

const latestWeek = (clerkUserId: string, before?: string) =>
  weeks.findOne({ clerkUserId, ...(before && { monday: { $lt: before } }) }, { sort: { monday: -1 } });

// Measured TDEE as the user's data says now
async function measuredTdeeNow(user: OnboardedDoc, estimateKcal: number): Promise<MeasuredTdee> {
  const weighIns = await findWeighIns(user.clerkUserId);
  const totals = await findTotals(user.clerkUserId, measuredTdeeDates(weighIns));
  const foodDays = [...totals].map(([date, { kcal }]) => ({ date, kcal }));
  return measuredTdee({ weighIns, foodDays, estimateKcal });
}

// Works Measured TDEE out again for the week of the latest Weigh-in, called when a Weigh-in is logged or replaced. Only
// the latest week: a Weigh-in logged late for the week before changes this week's, and earlier weeks are never
// rewritten (spec #214 stories 27 and 28)
export async function recalculateMeasuredTdee(user: OnboardedDoc): Promise<void> {
  const { clerkUserId } = user;
  const weighIns = await findWeighIns(clerkUserId);
  const monday = weighIns.at(-1)?.week;
  if (!monday) return;
  const estimateKcal = estimateOf(user);
  const [result, before] = await Promise.all([measuredTdeeNow(user, estimateKcal), latestWeek(clerkUserId, monday)]);
  const previousStartingKcal = before && !before.onEstimate ? before.startingKcal : estimateKcal;
  const startingKcal = stepStartingKcal(previousStartingKcal, result.kind === "value" ? result.kcal : estimateKcal);
  const week = {
    measuredTdee: result,
    estimateKcal,
    previousStartingKcal,
    startingKcal,
    onEstimate: result.kind !== "value" && startingKcal === estimateKcal,
    updatedAt: new Date(),
  };
  await upsertRacing(() => weeks.updateOne({ clerkUserId, monday }, { $set: week }, { upsert: true }));
}

// The kcal a day today's Daily Targets start from in place of the Activity Level's estimate; undefined on the estimate
export async function startingKcalOf(user: OnboardedDoc): Promise<number | undefined> {
  const latest = await latestWeek(user.clerkUserId);
  return latest && !latest.onEstimate ? latest.startingKcal : undefined;
}

// Where the Daily Targets start from, for GET /user: as of the latest week's Weigh-in, or as the data says now for a
// user who hasn't weighed in since Measured TDEE began, whose targets stay on the estimate until they do
export async function targetsStartOf(user: OnboardedDoc): Promise<TargetsStart> {
  const estimateKcal = estimateOf(user);
  const latest = await latestWeek(user.clerkUserId);
  if (!latest) {
    const measuredTdee = await measuredTdeeNow(user, estimateKcal);
    return { measuredTdee, estimateKcal, startingKcal: estimateKcal, awaitingWeighIn: true };
  }
  return {
    measuredTdee: latest.measuredTdee,
    estimateKcal,
    startingKcal: latest.onEstimate ? estimateKcal : latest.startingKcal,
    awaitingWeighIn: false,
  };
}

// The week's Measured TDEE document, and the one before it, for what the week did to the targets; null without one
export async function findMeasuredTdeeWeeks(clerkUserId: string, monday: string) {
  const [week, before] = await Promise.all([weeks.findOne({ clerkUserId, monday }), latestWeek(clerkUserId, monday)]);
  return { week, before };
}
