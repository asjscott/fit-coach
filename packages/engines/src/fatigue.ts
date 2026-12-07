import { isTrainingExercise, type Activity, type ActivityType, type Effort, type Muscle } from "@fit/shared";
import { exerciseBySlug } from "./data/exercises";
import { startOfLocalDate } from "./local-dates";
import { addCredits, creditsPerSet, localDateOf, type MuscleCredits } from "./week-ledger";
import { FATIGUE_HOURS, FATIGUE_LIMIT } from "./weekly-budget";

const FATIGUE_MS = FATIGUE_HOURS * 3_600_000;

// What fatigue needs from a finished Workout: each Set's own loggedAt, and when the Workout ended. Without its end, each
// Set counts from when it was logged
export type FatigueWorkout = {
  id: string;
  endedAt?: string;
  workoutExercises: readonly { slug: string; sets: readonly { loggedAt: string }[] }[];
};

// Each logged Set of an Exercise that credits Muscles: one in the library and not a Recovery Exercise. A Workout passed
// twice counts once. A Set counts from when it was logged, but never after its Workout ended, so a past Workout logged
// afterwards (#129) counts from its own day
export function* creditingSets(workouts: readonly FatigueWorkout[]) {
  const once = new Map(workouts.map((workout) => [workout.id, workout])).values();
  for (const { endedAt, workoutExercises } of once) {
    for (const { slug, sets } of workoutExercises) {
      const exercise = exerciseBySlug(slug);
      if (!exercise || !isTrainingExercise(exercise)) continue;
      for (const set of sets) {
        const loggedAt = endedAt && Date.parse(set.loggedAt) > Date.parse(endedAt) ? endedAt : set.loggedAt;
        yield { exercise, loggedAt };
      }
    }
  }
}

// What fatigue needs from an Activity: what it was, how long and hard, and when it ended
export type FatigueActivity = Pick<Activity, "id" | "type" | "minutes" | "effort" | "endedAt">;

// Set-equivalents a Muscle takes from 30 minutes of each type of Activity at Moderate Effort (ADR 0012). Judgement, as
// no study converts endurance work to Sets: running interferes with strength more than cycling, and descents load the
// quads. Tuned until the behaviour targets in the Activity route tests pass. "Other" is anything, so it adds none
const PER_HALF_HOUR: Record<ActivityType, Partial<Record<Muscle, number>>> = {
  run: { quads: 3, hamstrings: 1.5, glutes: 1, calves: 2 },
  ride: { quads: 2, hamstrings: 0.5, glutes: 1, calves: 0.5 },
  hike: { quads: 1.5, hamstrings: 0.5, glutes: 1.5, calves: 1 },
  swim: { lats: 2, upper_back: 1, front_delts: 1, triceps: 0.5 },
  sport: { quads: 1.5, hamstrings: 1.5, glutes: 1, calves: 1.5 },
  other: {},
};
const EFFORT_FACTOR: Record<Effort, number> = { easy: 0.5, moderate: 1, hard: 1.5 };
// The most one Activity adds to a Muscle, however long it was
const MOST_PER_ACTIVITY = 8;

// The Set-equivalents an Activity adds to each Muscle when it ends
export function activityCredits({ type, minutes, effort }: FatigueActivity): MuscleCredits {
  const credits: MuscleCredits = {};
  for (const [muscle, perHalfHour] of Object.entries(PER_HALF_HOUR[type]) as [Muscle, number][]) {
    credits[muscle] = Math.min(MOST_PER_ACTIVITY, (perHalfHour * minutes * EFFORT_FACTOR[effort]) / 30);
  }
  return credits;
}

// How much of a Set's or Activity's fatigue is left at now, from when it was logged or ended: all of it at once, none
// after FATIGUE_HOURS
const fatigueLeft = (from: string, now: Date) => Math.min(1, 1 - (now.getTime() - Date.parse(from)) / FATIGUE_MS);

// The hour of the day an Activity from an earlier day is read at, given the user's timezone
const ACTIVITY_READ_HOUR = 8;

// Each Muscle's fatigue from logged Sets, credited as in the Week Ledger, and from Activities (ADR 0012), which credit
// no Sets to the Ledger: in full now, fading in a straight line to nothing after FATIGUE_HOURS. A Muscle with none is
// absent. An Activity passed twice counts once. Given the user's timezone, an Activity that ended before today is read
// as at 8 am today, so what it holds back stays the same all day, as the Rest Day after a hard one does (FA3)
export function muscleFatigue(
  workouts: readonly FatigueWorkout[],
  now: Date,
  activities: readonly FatigueActivity[] = [],
  timeZone?: string,
): MuscleCredits {
  let fatigue: MuscleCredits = {};
  for (const { exercise, loggedAt } of creditingSets(workouts)) {
    const left = fatigueLeft(loggedAt, now);
    if (left > 0) fatigue = addCredits(fatigue, creditsPerSet(exercise), left);
  }
  const today = timeZone && startOfLocalDate(localDateOf(now, timeZone), timeZone);
  const morning = today && new Date(today.getTime() + ACTIVITY_READ_HOUR * 3_600_000);
  for (const activity of new Map(activities.map((activity) => [activity.id, activity])).values()) {
    const earlierDay = today && Date.parse(activity.endedAt) < today.getTime();
    const left = fatigueLeft(activity.endedAt, earlierDay && morning ? morning : now);
    if (left > 0) fatigue = addCredits(fatigue, activityCredits(activity), left);
  }
  return fatigue;
}

// Above FATIGUE_LIMIT, a Muscle's Exercises are left out of the plan unless nothing else helps the budget
export const tiredMuscles = (fatigue: MuscleCredits): Muscle[] =>
  (Object.entries(fatigue) as [Muscle, number][])
    .filter(([, value]) => value > FATIGUE_LIMIT)
    .map(([muscle]) => muscle);
