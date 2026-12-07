import {
  dayAfter,
  dayBefore,
  goalCheckWeeks,
  kcalPercentOn,
  latestWeekSummaryMonday,
  mondayBefore,
  mondayOf,
  weekDates,
  weekGoal,
  weekSummary,
} from "@fit/engines";
import { type OfferAnswer, UserProfile, type WeekSummary } from "@fit/shared";
import { findActivitiesSince } from "./activities";
import { keepTodaysTargets } from "./daily-targets";
import { findLatestAssessment } from "./assessments";
import { findCheckInsBetween } from "./check-ins";
import { db } from "./db";
import { ignoringDuplicateKey } from "./duplicate-key";
import { findMeasuredTdeeWeeks, startingKcalOf, targetsProfileOf, todayOf } from "./measured-tdee";
import { findNutritionWeek } from "./nutrition-history";
import { findAnsweredOffers, keepAnswer, weekOfferOf } from "./offers";
import { currentOrRebuiltPlannedWorkout } from "./planned-workouts";
import { findUser, setCalorieStep, unitOf, updateUser } from "./users";
import { findWeighIns, weighInChange } from "./weigh-ins";
import { findWorkoutsSince, toWorkout } from "./workouts";

// The only thing stored for the Week Summary (ADR 0009): that a user has seen a week's, one document per user and week
type SeenDoc = { clerkUserId: string; monday: string; seenAt: Date };

const seenWeeks = db.collection<SeenDoc>("weekSummariesSeen");

export async function ensureWeekSummaryIndexes() {
  await seenWeeks.createIndex({ clerkUserId: 1, monday: 1 }, { unique: true });
}

// Why a Week Summary can't be worked out
export type NoWeekSummary = "not-onboarded" | "no-such-week";

const isMonday = (date: string) => weekDates(date)[0] === date;

// The Week Summary for the Monday-to-Sunday week starting on `monday`, or "latest" for the week just ended, worked out
// live by weekSummary from History, food, Weigh-ins, Check-ins, the Working Levels, the saved Measured TDEE weeks and
// the answered offers, against the Goal the user had then. A week before the user onboarded, or not yet started, has none
export async function findWeekSummary(clerkUserId: string, requested: string): Promise<WeekSummary | NoWeekSummary> {
  const user = await findUser(clerkUserId);
  const onboardedAt = user?.onboardedAt;
  if (!user || !onboardedAt) return "not-onboarded";
  const timeZone = user.timeZone ?? "UTC";
  const now = new Date();
  const monday = requested === "latest" ? latestWeekSummaryMonday(now, timeZone) : requested;
  const firstWeek = mondayOf(onboardedAt, timeZone);
  if (!isMonday(monday) || monday < firstWeek || monday > mondayOf(now, timeZone)) return "no-such-week";

  const profile = UserProfile.pick({ goal: true, daysPerWeek: true }).required().parse(user.profile);
  const { daysPerWeek } = profile;
  const goal = weekGoal(profile.goal, user.goalChanges ?? [], monday, timeZone);
  const sunday = weekDates(monday)[6];
  const weekBefore = mondayBefore(monday);
  // A day's margin before the onboarding week's Monday covers any timezone
  const since = new Date(`${dayBefore(firstWeek)}T00:00:00Z`);
  // The food of the weeks before this one that the advice on being off track reads
  const weeksBefore = goalCheckWeeks(monday).slice(0, -1);
  // An Activity counts for its local date, and is found by when it ended, on that date: a day's margin before the
  // week's Monday covers any timezone. weekSummary keeps the week's dates
  const activitiesSince = new Date(`${dayBefore(monday)}T00:00:00Z`);
  const [
    docs,
    activities,
    food,
    seen,
    latestAssessment,
    weighIn,
    checkIns,
    checkInsBefore,
    targets,
    weighIns,
    answered,
    startingKcal,
    ...foodBefore
  ] = await Promise.all([
    findWorkoutsSince(clerkUserId, since),
    findActivitiesSince(clerkUserId, activitiesSince),
    findNutritionWeek(clerkUserId, monday),
    seenWeeks.findOne({ clerkUserId, monday }),
    findLatestAssessment(clerkUserId),
    weighInChange(clerkUserId, monday),
    findCheckInsBetween(clerkUserId, monday, sunday),
    findCheckInsBetween(clerkUserId, weekBefore, dayBefore(monday)),
    findMeasuredTdeeWeeks(clerkUserId, monday),
    findWeighIns(clerkUserId),
    findAnsweredOffers(clerkUserId),
    startingKcalOf(user),
    ...weeksBefore.map((week) => findNutritionWeek(clerkUserId, week)),
  ]);
  if (!food) return "not-onboarded";
  const summary = weekSummary({
    onboardedAt,
    monday,
    timeZone,
    daysPerWeek,
    goal,
    unit: unitOf(user),
    workouts: docs.map(toWorkout),
    activities,
    food,
    latestAssessment,
    weighIn,
    checkIns,
    checkInsBefore,
    targets,
    weighIns,
    advice: {
      foodBefore,
      answered: answered.map((doc) => ({ monday: doc.monday, offer: weekOfferOf(doc) })),
      startingKcal,
      kcalPercent: user.profile.kcalPercent,
      goalWeightKg: user.profile.goalWeightKg,
      goalChanges: user.goalChanges ?? [],
    },
  });
  return { ...summary, seen: !!seen };
}

// Why an offer can't be answered: there's none that week, or it was answered already
export type NoOffer = NoWeekSummary | "no-offer" | "answered";

// Answers the week's offer, once (spec #226 stories 48 to 54). Accepting a calorie step moves the kcal's percentage of
// maintenance from tomorrow: today's targets keep the percentage they had, and past days' stand. Not now changes
// nothing. Either way a new count of 3 weeks starts. Gives the Week Summary with the offer answered
export async function answerWeekOffer(
  clerkUserId: string,
  monday: string,
  answer: OfferAnswer,
): Promise<WeekSummary | NoOffer> {
  const summary = await findWeekSummary(clerkUserId, monday);
  if (typeof summary === "string") return summary;
  const { offer } = summary;
  if (!offer) return "no-offer";
  if (offer.answer) return "answered";
  if (!(await keepAnswer(clerkUserId, monday, offer, answer))) return "answered";

  if (offer.kind === "switch_to_recomp") {
    // Accepting changes the Goal as Profile would, which clears the calorie step and Goal Weight; declining clears the
    // Goal Weight (stories 60 and 61)
    const profile = answer === "accepted" ? { goal: "recomp" as const } : { goalWeightKg: null };
    await updateUser(clerkUserId, { profile });
    await keepTodaysTargets(clerkUserId);
    // As a Profile change, a failed rebuild stays due for the phone's next ask for a plan
    if (answer === "accepted") await currentOrRebuiltPlannedWorkout(clerkUserId).catch(() => undefined);
  } else if (answer === "accepted" && offer.kcalPercent) {
    const user = (await findUser(clerkUserId))!;
    const today = todayOf(user);
    // Today's targets stored as they are, and kept at today's percentage until tomorrow
    await keepTodaysTargets(clerkUserId);
    await setCalorieStep(clerkUserId, {
      kcalPercent: offer.kcalPercent.to,
      kcalPercentFrom: dayAfter(today),
      kcalPercentBefore: kcalPercentOn(targetsProfileOf(user).profile, today),
    });
  }
  return (await findWeekSummary(clerkUserId, monday)) as WeekSummary;
}

// Records that the user has seen the week's summary. Idempotent: the first time is the one kept
export async function markWeekSeen(clerkUserId: string, monday: string): Promise<void> {
  await ignoringDuplicateKey(() =>
    seenWeeks.updateOne({ clerkUserId, monday }, { $setOnInsert: { seenAt: new Date() } }, { upsert: true }),
  );
}
