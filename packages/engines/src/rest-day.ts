import type { Activity } from "@fit/shared";
import { localDateText } from "./local-dates";
import { trainingWorkouts } from "./recovery-workout";
import { thisWeek, type FinishedWorkoutSets } from "./training-summaries";

// Why the Coach recommends a Rest Day
export type RestDayReason = "days-per-week-reached" | "trained-today" | "trained-yesterday" | "hard-activity-yesterday";

// What the Rest Day rule reads of an Activity
export type RestDayActivity = Pick<Activity, "minutes" | "effort" | "date">;

// Spec #246 story 27: Hard for 30 minutes or more, or any Effort for 90 or more
const HARD_MINUTES = 30;
const LONG_MINUTES = 90;

const isHard = ({ minutes, effort }: RestDayActivity) =>
  minutes >= LONG_MINUTES || (effort === "hard" && minutes >= HARD_MINUTES);

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// The hard Activity dated the phone's local day, the longest when there are several, as the Rest Day line names it;
// undefined with none. By its date, as the Day Summary lists a day's Activities (RA4), not by when it ended: one past
// midnight, or logged in another timezone, stays on its day
export function hardActivityOn<A extends RestDayActivity>(activities: readonly A[], day: Date): A | undefined {
  return activities
    .filter((activity) => isHard(activity) && activity.date === localDateText(day))
    .reduce<A | undefined>(
      (longest, activity) => (longest && longest.minutes >= activity.minutes ? longest : activity),
      undefined,
    );
}

// The Workouts finished today, on the phone's local day. Pass the Workouts with the Pending ones. A Recovery Workout
// isn't training, so it leaves the day's Planned Workout on offer
export const finishedToday = <Workout extends FinishedWorkoutSets>(workouts: readonly Workout[], now: Date) =>
  trainingWorkouts(workouts).filter(({ endedAt }) => sameDay(new Date(endedAt), now));

// Whether today is a Rest Day, on the phone's local days like This Week, or null. Advice only. Pass the Workouts and
// Activities with the Pending ones; offline the rest are unknown, which can only miss a recommendation, never make a
// wrong one. A Recovery Workout isn't training, so it counts for nothing here. An Activity never counts as trained or
// towards days per week: only a hard one yesterday can make today a Rest Day, when the week's Workouts still fit
export function restDay(
  allWorkouts: readonly FinishedWorkoutSets[],
  now: Date,
  daysPerWeek?: number,
  activities: readonly RestDayActivity[] = [],
): RestDayReason | null {
  const workouts = trainingWorkouts(allWorkouts);
  const { workoutCount } = thisWeek(workouts, now);
  if (daysPerWeek !== undefined && workoutCount >= daysPerWeek) return "days-per-week-reached";

  const finishedOn = (day: Date) => workouts.some(({ endedAt }) => sameDay(new Date(endedAt), day));
  if (finishedOn(now)) return "trained-today";

  if (daysPerWeek === undefined) return null;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const daysAfterToday = 6 - ((now.getDay() + 6) % 7);
  // Today is the gap day, so the Workouts left must fit, one a day, into the days after it
  if (daysPerWeek - workoutCount > daysAfterToday) return null;
  if (finishedOn(yesterday)) return "trained-yesterday";
  return hardActivityOn(activities, yesterday) ? "hard-activity-yesterday" : null;
}
