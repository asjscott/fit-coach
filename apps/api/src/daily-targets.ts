import { isDeepStrictEqual } from "node:util";
import { activityKcal, dailyTargets, kcalForActivities, withKcalForActivities } from "@fit/engines";
import type { DailyTargets } from "@fit/shared";
import { findActivitiesOn } from "./activities";
import { db } from "./db";
import { upsertRacing } from "./duplicate-key";
import { type OnboardedDoc, startingKcalOf, targetsProfileOf, todayOf } from "./measured-tdee";
import { findUser } from "./users";

// The shape of a daily targets document in MongoDB: the last Daily Targets a user's local date had (spec #188), before
// any kcal for its Activities, and whether they started from the Activity Level rather than Measured TDEE, which
// decides whether its Activities add kcal (ADR 0012). Documents kept before #250 don't say
type DailyTargetsDoc = {
  clerkUserId: string;
  date: string;
  targets: DailyTargets;
  onActivityLevel?: boolean;
  updatedAt: Date;
};

// A date's Daily Targets before its Activities, and whether they started from the Activity Level
type BaseTargets = { targets: DailyTargets; onActivityLevel: boolean };

const keptTargets = db.collection<DailyTargetsDoc>("dailyTargets");

export async function ensureDailyTargetsIndexes() {
  // One set of targets per user per local date
  await keptTargets.createIndex({ clerkUserId: 1, date: 1 }, { unique: true });
}

// Today's Daily Targets as they are now, before its Activities: from the user's latest Weigh-in, Activity Level and
// Goal, or from Measured TDEE once it's in use (ADR 0010)
async function currentTargets(user: OnboardedDoc, today: string): Promise<BaseTargets> {
  const { profile, weightKg } = targetsProfileOf(user);
  const startingKcal = await startingKcalOf(user);
  return {
    targets: dailyTargets(profile, weightKg, today, startingKcal),
    onActivityLevel: startingKcal === undefined,
  };
}

// Stores today's Daily Targets, today being today in the user's timezone, so they stand once the day is over. Called
// whenever today is read, food is logged to it, or something the targets depend on changes. Nothing before onboarding.
// Its Activities' kcal aren't stored: they're added whenever the day is read, so an edited or deleted Activity counts
// as it is now
export async function keepTodaysTargets(clerkUserId: string): Promise<void> {
  const latest = async () => {
    const user = await findUser(clerkUserId);
    if (!user?.onboardedAt) return null;
    const date = todayOf(user);
    return { date, ...(await currentTargets(user, date)) };
  };
  let today = await latest();
  while (today) {
    const { date, targets, onActivityLevel } = today;
    await upsertRacing(() =>
      keptTargets.updateOne(
        { clerkUserId, date },
        { $set: { targets, onActivityLevel, updatedAt: new Date() } },
        { upsert: true },
      ),
    );
    // A change made since the user was read may have stored its targets before these replaced them
    const now = await latest();
    if (isDeepStrictEqual(now, today)) return;
    today = now;
  }
}

// A date's Daily Targets, and the kcal its Activities added to them
export type DayTargets = { targets: DailyTargets; kcalForActivities: number };

// The date's Daily Targets: today's as they are now, a past day's as they last were (the nearest earlier stored day's
// when it has none of its own), and the current ones for a past day before any were stored or a day to come. While
// they started from the Activity Level, half the day's Activity kcal is added (ADR 0012)
export async function targetsOn(user: OnboardedDoc, date: string): Promise<DayTargets> {
  return (await dayTargetsOn(user, [date]))[0];
}

// The same for several dates, in their order: the targets alone
export async function targetsOnDates(user: OnboardedDoc, dates: string[]): Promise<DailyTargets[]> {
  return (await dayTargetsOn(user, dates)).map(({ targets }) => targets);
}

async function dayTargetsOn(user: OnboardedDoc, dates: string[]): Promise<DayTargets[]> {
  const [base, activities] = await Promise.all([baseTargetsOn(user, dates), findActivitiesOn(user.clerkUserId, dates)]);
  const { profile, weightKg } = targetsProfileOf(user);
  return dates.map((date, i) => {
    const { targets, onActivityLevel } = base[i];
    const kcals = activities.filter((activity) => activity.date === date).map((one) => activityKcal(one, weightKg));
    const added = onActivityLevel ? kcalForActivities(kcals) : 0;
    return { targets: withKcalForActivities(targets, added, profile.fibreTargetG), kcalForActivities: added };
  });
}

// The dates' Daily Targets before their Activities
async function baseTargetsOn(user: OnboardedDoc, dates: string[]): Promise<BaseTargets[]> {
  const today = todayOf(user);
  if (dates.includes(today)) await keepTodaysTargets(user.clerkUserId);
  const past = dates.filter((date) => date <= today).sort();
  const current = await currentTargets(user, today);
  if (!past.length) return dates.map(() => current);
  const { clerkUserId } = user;
  const [before, within] = await Promise.all([
    keptTargets.findOne({ clerkUserId, date: { $lt: past[0] } }, { sort: { date: -1 } }),
    keptTargets
      .find({ clerkUserId, date: { $gte: past[0], $lte: past[past.length - 1] } })
      .sort({ date: -1 })
      .toArray(),
  ]);
  // Newest first
  const kept = before ? [...within, before] : within;
  return dates.map((date) => {
    const nearest = date <= today ? kept.find((doc) => doc.date <= date) : undefined;
    if (!nearest) return current;
    // A day kept before #250 is taken to start where the targets start now
    return { targets: nearest.targets, onActivityLevel: nearest.onActivityLevel ?? current.onActivityLevel };
  });
}
