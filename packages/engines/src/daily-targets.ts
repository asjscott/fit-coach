import {
  type ActivityLevel,
  type DailyTargets,
  DEFAULT_ACTIVITY_LEVEL,
  type Goal,
  type TargetRate,
  type UserProfile,
  WATER_GLASS_ML,
} from "@fit/shared";

// What the Daily Targets are worked out from, besides the body weight
export type TargetsProfile = Pick<UserProfile, "gender" | "birthYear" | "heightCm" | "goal"> &
  Partial<
    Pick<
      UserProfile,
      "activityLevel" | "fibreTargetG" | "kcalPercent" | "kcalPercentFrom" | "kcalPercentBefore" | "goalWeightKg"
    >
  >;

// Maintenance as BMR × the Activity Level, in thousandths so the sums stay exact: 1.2, 1.375, 1.55, 1.725
const ACTIVITY_PER_MILLE: Record<ActivityLevel, number> = {
  sedentary: 1200,
  lightly_active: 1375,
  active: 1550,
  very_active: 1725,
};

// The calories as a percentage of maintenance: a 20% cut, a 10% surplus, or maintenance
export const GOAL_PERCENT: Record<Goal, number> = { lose_fat: 80, build_muscle: 110, recomp: 100, athletic: 100 };

// A calorie step moves the Goal's percentage this many points, never past the Goal's bounds, both ends included, so no
// series of steps can take the targets somewhere unsafe (spec #226 story 50, ADR 0011)
export const KCAL_STEP = 5;
export const KCAL_PERCENT_BOUNDS: Record<Goal, { min: number; max: number }> = {
  lose_fat: { min: 70, max: 90 },
  build_muscle: { min: 103, max: 120 },
  recomp: { min: 95, max: 105 },
  athletic: { min: 95, max: 105 },
};

// The kcal as a percentage of maintenance on a date: the accepted calorie step's from the day it applies, the one
// before it on the days before, and the Goal's own without one
export function kcalPercentOn(profile: TargetsProfile, date: string): number {
  const { goal, kcalPercent, kcalPercentFrom, kcalPercentBefore } = profile;
  const percent = kcalPercentFrom && date < kcalPercentFrom ? kcalPercentBefore : kcalPercent;
  return percent ?? GOAL_PERCENT[goal];
}

// Each Goal's Target Rate (ADR 0011): the weekly weight change it aims for, as % of body weight, both ends included.
// Today's GOAL_PERCENT lands inside them: a 20% cut is about −0.6% a week at 80 kg, a 10% surplus about +0.3%
export const TARGET_RATES: Record<Goal, TargetRate> = {
  lose_fat: { min: -1, max: -0.5 },
  build_muscle: { min: 0.1, max: 0.5 },
  recomp: { min: -0.25, max: 0.25 },
  athletic: { min: -0.25, max: 0.25 },
};

const PROTEIN_G_PER_KG: Record<Goal, number> = { lose_fat: 2, build_muscle: 2, recomp: 2, athletic: 1.6 };
const FAT_G_PER_KG = 0.8;
const KCAL_PER_G = { protein: 4, fat: 9, carbs: 4 };
const FIBRE_G_PER_1000_KCAL = 40;
const WATER_ML_PER_KG = 35;

const toNearest = (value: number, step: number) => Math.round(value / step) * step;

// Mifflin-St Jeor's BMR, in kcal a day
function bmrOf(profile: TargetsProfile, weightKg: number, today: string): number {
  const age = Number(today.slice(0, 4)) - profile.birthYear;
  return 10 * weightKg + 6.25 * profile.heightCm - 5 * age + (profile.gender === "male" ? 5 : -161);
}

const activityOf = (profile: TargetsProfile) => ACTIVITY_PER_MILLE[profile.activityLevel ?? DEFAULT_ACTIVITY_LEVEL];

// What the Activity Level says the user burns: Mifflin-St Jeor × the Activity Level, to the kcal. Measured TDEE is
// judged against it and the Daily Targets go back to it without one (ADR 0010)
export function activityLevelEstimate(profile: TargetsProfile, weightKg: number, today: string): number {
  return Math.round((bmrOf(profile, weightKg, today) * activityOf(profile)) / 1000);
}

// The kcal target from a starting kcal a day at a percentage of it, to 10 kcal
export const kcalAtPercent = (startingKcal: number, percent: number) => toNearest((startingKcal * percent) / 100, 10);

// The kcal target from a starting kcal a day: the Goal's adjustment on it, to 10 kcal
export const goalKcal = (startingKcal: number, goal: Goal) => kcalAtPercent(startingKcal, GOAL_PERCENT[goal]);

// The user's Daily Targets, the same every day (spec #158) but for kcal a day's Activities add (withKcalForActivities).
// Mifflin-St Jeor × the Activity Level, set by the Goal; the macros from the body weight, with carbs filling the rest
// of the calories. A starting kcal, from Measured TDEE, takes the place of Mifflin-St Jeor × the Activity Level
// (ADR 0010), and an accepted calorie step the Goal's percentage (ADR 0011). Only the server calls this
export function dailyTargets(
  profile: TargetsProfile,
  weightKg: number,
  today: string,
  startingKcal?: number,
): DailyTargets {
  const percent = kcalPercentOn(profile, today);
  const kcal =
    startingKcal === undefined
      ? toNearest((bmrOf(profile, weightKg, today) * activityOf(profile) * percent) / 100_000, 10)
      : kcalAtPercent(startingKcal, percent);

  // Lose_fat's protein is from a Goal Weight lower than the weight, so a heavier user isn't set an outsized target
  // (spec #226 story 59)
  const { goal, goalWeightKg } = profile;
  const proteinKg =
    goal === "lose_fat" && goalWeightKg !== undefined && goalWeightKg < weightKg ? goalWeightKg : weightKg;
  const proteinG = Math.round(PROTEIN_G_PER_KG[goal] * proteinKg);
  const fatG = Math.round(FAT_G_PER_KG * weightKg);

  return {
    kcal,
    proteinG,
    fatG,
    ...followingKcal(kcal, proteinG, fatG, profile.fibreTargetG),
    waterMl: toNearest(WATER_ML_PER_KG * weightKg, WATER_GLASS_ML),
  };
}

// What follows the kcal: carbs fill what protein and fat leave, and the default fibre is per 1,000 kcal
function followingKcal(kcal: number, proteinG: number, fatG: number, fibreTargetG: number | undefined) {
  const carbsKcal = kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  return {
    carbsG: Math.max(0, Math.round(carbsKcal / KCAL_PER_G.carbs)),
    fibreG: fibreTargetG ?? Math.round((kcal * FIBRE_G_PER_1000_KCAL) / 1000),
  };
}

// The kcal a day's Activities add to its target while the Daily Targets start from the Activity Level, which never
// includes them: half their estimated kcal, to the target's 10 kcal (ADR 0012). Once the targets start from Measured
// TDEE they already include the user's usual Activities, so the server adds nothing
export const kcalForActivities = (activityKcals: readonly number[]) =>
  toNearest(activityKcals.reduce((sum, kcal) => sum + kcal, 0) / 2, 10);

// A day's Daily Targets with kcal added for its Activities: the carbs and the default fibre follow the kcal, as they do
// from the start; protein, fat and water stay
export function withKcalForActivities(
  targets: DailyTargets,
  addedKcal: number,
  fibreTargetG: number | undefined,
): DailyTargets {
  if (!addedKcal) return targets;
  const kcal = targets.kcal + addedKcal;
  return { ...targets, kcal, ...followingKcal(kcal, targets.proteinG, targets.fatG, fibreTargetG) };
}
