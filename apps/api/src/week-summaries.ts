import {
  dayAfter,
  dayBefore,
  GOAL_CHECK_WEEKS,
  GOAL_PERCENT,
  kcalPercentOn,
  latestWeekSummaryMonday,
  mondayBefore,
  mondayOf,
  offTrackAdvice,
  type OffTrackWeek,
  weekDates,
  weekKcal,
  weeklyAverages,
  weekSummary,
} from "@fit/engines";
import {
  bodyWeightInUnit,
  DEFAULT_WEIGHT_UNIT,
  type Goal,
  hasGoalWeight,
  type NutritionWeek,
  type OfferAnswer,
  type TrendWeighIn,
  UserProfile,
  type WeekOffer,
  type WeekSummary,
} from "@fit/shared";
import { keepTodaysTargets } from "./daily-targets";
import { findLatestAssessment } from "./assessments";
import { findCheckInsBetween } from "./check-ins";
import { db } from "./db";
import { ignoringDuplicateKey } from "./duplicate-key";
import { goalCheckAsOf } from "./goal-check";
import { findMeasuredTdeeWeeks, type OnboardedDoc, startingKcalOf, targetsProfileOf, todayOf } from "./measured-tdee";
import { findNutritionWeek } from "./nutrition-history";
import { findAnsweredOffers, keepAnswer, weekOfferOf } from "./offers";
import { currentOrRebuiltPlannedWorkout } from "./planned-workouts";
import { findUser, setCalorieStep, updateUser } from "./users";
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
// live by weekSummary from History, food, Weigh-ins, Check-ins, the Working Levels and the saved Measured TDEE weeks. A
// week before the user onboarded, or not yet started, has none
export async function findWeekSummary(clerkUserId: string, requested: string): Promise<WeekSummary | NoWeekSummary> {
  const user = await findUser(clerkUserId);
  const onboardedAt = user?.onboardedAt;
  if (!user || !onboardedAt) return "not-onboarded";
  const timeZone = user.timeZone ?? "UTC";
  const now = new Date();
  const monday = requested === "latest" ? latestWeekSummaryMonday(now, timeZone) : requested;
  const firstWeek = mondayOf(onboardedAt, timeZone);
  if (!isMonday(monday) || monday < firstWeek || monday > mondayOf(now, timeZone)) return "no-such-week";

  const { goal, daysPerWeek } = UserProfile.pick({ goal: true, daysPerWeek: true }).required().parse(user.profile);
  const sunday = weekDates(monday)[6];
  const weekBefore = mondayBefore(monday);
  // A day's margin before the onboarding week's Monday covers any timezone
  const since = new Date(`${dayBefore(firstWeek)}T00:00:00Z`);
  const [docs, food, seen, latestAssessment, weighIn, checkIns, checkInsBefore, targets, weighIns] = await Promise.all([
    findWorkoutsSince(clerkUserId, since),
    findNutritionWeek(clerkUserId, monday),
    seenWeeks.findOne({ clerkUserId, monday }),
    findLatestAssessment(clerkUserId),
    weighInChange(clerkUserId, monday),
    findCheckInsBetween(clerkUserId, monday, sunday),
    findCheckInsBetween(clerkUserId, weekBefore, dayBefore(monday)),
    findMeasuredTdeeWeeks(clerkUserId, monday),
    findWeighIns(clerkUserId),
  ]);
  if (!food) return "not-onboarded";
  const unit = user.unit ?? DEFAULT_WEIGHT_UNIT;
  const advice = await adviceOn(user, goal, monday, food, weighIns);
  const summary = weekSummary({
    onboardedAt,
    monday,
    timeZone,
    daysPerWeek,
    goal,
    unit: user.unit ?? DEFAULT_WEIGHT_UNIT,
    workouts: docs.map(toWorkout),
    food,
    latestAssessment,
    weighIn,
    checkIns,
    checkInsBefore,
    targets,
    goalCheck: goalCheckAsOf(goal, weighIns, sunday, unit),
  });
  return {
    ...summary,
    ...(advice.offer && { offer: advice.offer }),
    ...(advice.line && { offTrackLine: advice.line }),
    seen: !!seen,
  };
}

// The Monday `weeks` weeks before this one
function mondayWeeksBefore(monday: string, weeks: number) {
  let week = monday;
  for (let i = 0; i < weeks; i++) week = mondayBefore(week);
  return week;
}

// The offer to switch the Goal to recomp once the week's average weight reaches the Goal Weight (spec #226 story 60):
// at or under it losing fat, at or over it building muscle. Declining clears the Goal Weight, so it isn't made again
function goalWeightReached(
  user: OnboardedDoc,
  goal: Goal,
  monday: string,
  weighIns: readonly TrendWeighIn[],
): WeekOffer | undefined {
  const { goalWeightKg } = user.profile;
  if (goalWeightKg === undefined || !hasGoalWeight(goal)) return undefined;
  const average = weeklyAverages(weighIns).find(({ week }) => week === monday)?.kg;
  if (average === undefined) return undefined;
  if (goal === "lose_fat" ? average > goalWeightKg : average < goalWeightKg) return undefined;
  const unit = user.unit ?? DEFAULT_WEIGHT_UNIT;
  const line = `You've reached ${bodyWeightInUnit(goalWeightKg, unit)} ${unit}. Switch your Goal to recomp?`;
  return { kind: "switch_to_recomp", line, answer: null };
}

// The week's offer, or the Coach's line on 3 weeks off track (spec #226 stories 41 to 51, ADR 0011): the offer as
// answered once the user has, otherwise worked out live from the 3 weeks ending with this one, as the data and the
// targets are now. A new count of 3 weeks starts after the latest answered calorie step
async function adviceOn(
  user: OnboardedDoc,
  goal: Goal,
  monday: string,
  food: NutritionWeek,
  weighIns: readonly TrendWeighIn[],
): Promise<{ offer?: WeekOffer; line?: string }> {
  const { clerkUserId } = user;
  const unit = user.unit ?? DEFAULT_WEIGHT_UNIT;
  // Oldest first, ending with this week, whose food is already loaded
  const mondays = Array.from({ length: GOAL_CHECK_WEEKS }, (_, i) =>
    mondayWeeksBefore(monday, GOAL_CHECK_WEEKS - 1 - i),
  );
  const [answered, startingKcal, ...earlierFood] = await Promise.all([
    findAnsweredOffers(clerkUserId),
    startingKcalOf(user),
    ...mondays.slice(0, -1).map((week) => findNutritionWeek(clerkUserId, week)),
  ]);
  const own = answered.find((offer) => offer.monday === monday);
  if (own) return { offer: weekOfferOf(own) };
  // One offer a week: the Goal Weight reached comes before a calorie step, since the job it's for is done
  const switchOffer = goalWeightReached(user, goal, monday, weighIns);
  if (switchOffer) return { offer: switchOffer };

  const foods = [...earlierFood, food];
  const weeks = mondays.map((week, i): OffTrackWeek => ({
    monday: week,
    goalCheck: goalCheckAsOf(goal, weighIns, weekDates(week)[6], unit),
    kcal: foods[i] ? weekKcal(foods[i]) : undefined,
  }));
  const lastAnswered = answered.find(({ kind }) => kind === "kcal_down" || kind === "kcal_up")?.monday;
  const advice = offTrackAdvice(weeks, {
    goal,
    kcalPercent: user.profile.kcalPercent ?? GOAL_PERCENT[goal],
    startingKcal,
    lastAnswered,
    unit,
  });
  if (!advice) return {};
  if (advice.kind === "line") return { line: advice.line };
  const { offer: kind, kcalPercent, kcal, line } = advice;
  return { offer: { kind, line, kcalPercent, kcal, answer: null } };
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
