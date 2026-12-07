import {
  holdTimeSeconds,
  mobilitySeconds,
  restDay,
  summarizeWorkout,
  type FinishedWorkoutSets,
  type MobilityFocus,
  type RecoveryExercise,
  type RestDayActivity,
  type RestDayReason,
} from "@fit/engines";
import type { Activity, ActivityLevel, WeightUnit } from "@fit/shared";
import {
  estimatedTimeLabel,
  lengthLabel,
  relativeDayLabel,
  secondsLabel,
  setsLabel,
  volumeLabel,
} from "../workouts/format";
import { hardActivityRestReason, workoutName } from "./day-summary";

// Whether Today asks for the Activity Level (spec #158 story 4): only a user onboarded before it was asked has none,
// and they're asked once. Skipped is undefined until the phone has read it
export const asksActivityLevel = ({
  activityLevel,
  skipped,
}: {
  activityLevel: ActivityLevel | undefined;
  skipped: boolean | undefined;
}) => activityLevel === undefined && skipped === false;

// What Today knows about the user's Workouts: History loading, loaded (with or without any Workouts yet), or
// unavailable offline, when only the Pending Workouts on the phone are known (ADR 0001)
export type TodayState = "loading" | "loaded" | "first-run" | "offline";

// Which state Today is in, from whether History has loaded or failed, and how many Workouts there are
// with the Pending ones
export function todayState({
  historyLoaded,
  failed,
  workoutCount,
}: {
  historyLoaded: boolean;
  failed: boolean;
  workoutCount: number;
}): TodayState {
  if (historyLoaded) return workoutCount ? "loaded" : "first-run";
  return failed ? "offline" : "loading";
}

// Where the Planned Workout stands on Today: on show, on its way after an upload, or asking for a connection in place
// of a stale copy
export type TodayPlan = "planned" | "planning" | "connect" | "none";

// A Workout under way is what's on offer, so Resume stands alone until it's finished or discarded. A stale plan is
// never shown (ADR 0003)
export function todayPlan({
  isLoaded,
  workoutInProgress,
  hasPlan,
  stale,
  syncing = false,
}: {
  isLoaded: boolean;
  workoutInProgress: boolean;
  hasPlan: boolean;
  stale: boolean;
  syncing?: boolean;
}): TodayPlan {
  if (!isLoaded || workoutInProgress || !hasPlan) return "none";
  if (!stale) return "planned";
  return syncing ? "planning" : "connect";
}

// Finishing a Workout offline makes the plan stale, which is just when a Rest Day is likely, so a stale plan counts too.
// Pass the Workouts and Activities with the Pending ones, so a hard Activity logged offline counts too
export const todayRestDay = (
  plan: TodayPlan,
  workouts: readonly FinishedWorkoutSets[],
  now: Date,
  daysPerWeek: number | undefined,
  activities: readonly RestDayActivity[] = [],
) => (plan === "none" ? null : restDay(workouts, now, daysPerWeek, activities));

const WHY_REST: Record<Exclude<RestDayReason, "hard-activity-yesterday">, string> = {
  "days-per-week-reached": "You've reached your days per week.",
  "trained-today": "You've trained today.",
  "trained-yesterday": "You trained yesterday, and this week's Workouts still fit.",
};

// The Rest Day card's line: why, naming yesterday's Activity when it was that, and that training is still allowed.
// Pass the Activities todayRestDay was given
export function restDayLine(
  reason: RestDayReason,
  activities: readonly (RestDayActivity & Pick<Activity, "type" | "name">)[],
  now: Date,
) {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  const why =
    reason === "hard-activity-yesterday"
      ? hardActivityRestReason(activities, yesterday, "Yesterday")
      : WHY_REST[reason];
  return `${why} You can still train if you want to.`;
}

// The one card at the top of Today. On a finished day it's "day-summary": the Day Summary's Tomorrow card and receipt
// stand in for it, higher up, and for the recovery links under it
export type TodayCard =
  "loading" | "resume" | "assessment" | "day-summary" | "done" | "rest" | "ready" | "connect" | "manual";

// Waits for the phone and History, so that a day already finished doesn't flash as ready to train
export function todayCard({
  isLoaded,
  state,
  plan,
  workoutInProgress,
  assessmentFirst,
  finishedToday,
  restDay: restDayReason,
  dayFinished,
}: {
  isLoaded: boolean;
  state: TodayState;
  plan: TodayPlan;
  workoutInProgress: boolean;
  assessmentFirst: boolean;
  finishedToday: boolean;
  restDay: RestDayReason | null;
  // The Day Summary's finished (day-summary.ts)
  dayFinished: boolean;
}): TodayCard {
  if (workoutInProgress) return "resume";
  if (!isLoaded || state === "loading") return "loading";
  if (assessmentFirst) return "assessment";
  if (dayFinished) return "day-summary";
  if (finishedToday) return "done";
  if (restDayReason) return "rest";
  if (plan === "planned") return "ready";
  return plan === "none" ? "manual" : "connect";
}

const counted = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// What the day's Workouts came to, Volume in the user's unit: "18 Sets · 44 min · 6,240 kg"
export function todayLoggedLine(workouts: readonly FinishedWorkoutSets[], weightUnit: WeightUnit) {
  const summaries = workouts.map(summarizeWorkout);
  const total = (field: "sets" | "durationMs" | "volumeKg") => summaries.reduce((sum, s) => sum + s[field], 0);
  const volumeKg = total("volumeKg");
  return [
    setsLabel(total("sets")),
    lengthLabel(total("durationMs")),
    ...(volumeKg ? [`${volumeLabel(volumeKg, weightUnit)} ${weightUnit}`] : []),
  ].join(" · ");
}

// The plan's sheet says it on its own, and the day's card at the end of todayPlanLine
export const LIGHTER_AFTER_CHECK_IN = "Lighter after your check-in";

// The check-in's row in the plan's sheet: the Full workout chip, and below it the note that the check-in made the
// Workout lighter. It sits below the ratings, so coming and going as you rate moves nothing above them, and takes no
// space when it's gone (#147)
export function checkInLighterRow({ lighter, fullWorkout }: { lighter: boolean; fullWorkout: boolean }) {
  const chip = lighter || fullWorkout;
  return { shown: chip, note: lighter, chip };
}

// The plan's sheet, when the Workout pairs Exercises to fit its Length (#96), and under each paired Exercise. The
// partner's name is the library's, as it is (#111)
export const SUPERSETS_TO_FIT = "Paired into supersets to fit the time";
export const supersetWithLabel = (partnerName: string) => `Superset with ${partnerName}`;

export const mobilityFocusLabels: Record<MobilityFocus, string> = {
  full_body: "Full body",
  hips_and_legs: "Hips and legs",
  back_and_shoulders: "Back and shoulders",
};

// How long a hold of a Mobility Workout takes, and how it's made up: "1 min 50 s · 45 s per side"
export function mobilityHoldLine(hold: RecoveryExercise, setLabel: string) {
  return [secondsLabel(holdTimeSeconds(hold)), ...(hold.sets > 1 ? [setsLabel(hold.sets)] : []), setLabel].join(" · ");
}

// The whole list: "14 holds · About 20 min"
export const mobilityTotalLine = (holds: readonly RecoveryExercise[]) =>
  `${counted(holds.length, "hold")} · ${estimatedTimeLabel(mobilitySeconds(holds))}`;

export const NO_OTHER_HOLDS = "There are no other holds you can do with your injuries and equipment.";

// What's in a Planned Workout: "6 Exercises · 18 Sets · About 45 min", and "· lighter after your check-in" when it
// took Sets off
export function todayPlanLine(
  plannedExercises: readonly { sets: number }[],
  estimatedSeconds: number,
  lighter = false,
) {
  const sets = plannedExercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  return [
    counted(plannedExercises.length, "Exercise"),
    setsLabel(sets),
    estimatedTimeLabel(estimatedSeconds),
    ...(lighter ? [LIGHTER_AFTER_CHECK_IN.toLowerCase()] : []),
  ].join(" · ");
}

// Where today's check-in stands: not yet read from the phone, or read and made or not
export type CheckInState = "unread" | "not-checked-in" | "checked-in";

// The check-in card sits under the day's card only while there's a Planned Workout to start, and goes once the user
// checks in or a Workout starts that day
export const showsCheckIn = ({
  card,
  hasDaysWorkout,
  checkIn,
}: {
  card: TodayCard;
  hasDaysWorkout: boolean;
  checkIn: CheckInState;
}) => (card === "ready" || card === "rest") && hasDaysWorkout && checkIn === "not-checked-in";

// The last Workout on Today, in one line: "Last workout · Chest, back and quads · Yesterday"
export const lastWorkoutHeadline = (workout: FinishedWorkoutSets, now: Date) =>
  `Last workout · ${workoutName(workout)} · ${relativeDayLabel(workout.startedAt, now)}`;

// The Weekly Streak at the right of today's date: "🔥 3", or null at 0 and when it can't be worked out (offline)
export const streakBadge = (streak: number | null) => (streak ? `🔥 ${streak}` : null);
