import { activityKcal, loggableDates } from "@fit/engines";
import {
  ActivityUpload,
  isNamedActivityType,
  MAX_ACTIVITY_MINUTES,
  type Activity,
  type ActivityType,
  type Effort,
} from "@fit/shared";
import { wholeNumber } from "../nutrition/format";
import { weekdayLabel } from "../workouts/format";

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  run: "Run",
  ride: "Ride",
  hike: "Hike",
  swim: "Swim",
  sport: "Sport",
  other: "Other",
};

// The talk test (GLOSSARY.md, Effort): how each Effort is described where it's picked
export const EFFORT_LABELS: Record<Effort, { label: string; talkTest: string }> = {
  easy: { label: "Easy", talkTest: "You could chat" },
  moderate: { label: "Moderate", talkTest: "Short sentences" },
  hard: { label: "Hard", talkTest: "A few words at a time" },
};

// What an Activity was: "Run", or "run" inside a sentence; a sport or other by its name
export const activityName = ({ type, name }: Pick<Activity, "type" | "name">, inSentence = false) =>
  name ?? (inSentence ? ACTIVITY_TYPE_LABELS[type].toLowerCase() : ACTIVITY_TYPE_LABELS[type]);

// How long and hard an Activity was: "45 min · Moderate"
export const activityAmount = ({ minutes, effort }: Pick<Activity, "minutes" | "effort">) =>
  `${minutes} min · ${EFFORT_LABELS[effort].label}`;

// History's line for an Activity: "Run · 45 min · Moderate", a sport or other by its name
export const activityLine = (activity: Pick<Activity, "type" | "name" | "minutes" | "effort">) =>
  `${activityName(activity)} · ${activityAmount(activity)}`;

// An Activity's estimated kcal, net of resting, from the latest Weigh-in (ADR 0012): "498 kcal", whether or not they
// add to the day's target. Null in the sheet until the minutes and Effort are given, and without a weight
export function activityKcalLine(
  { type, minutes, effort }: { type: ActivityType; minutes: number | string; effort: Effort | null },
  weightKg: number | undefined,
): string | null {
  const count = typeof minutes === "number" ? minutes : Number(minutes.trim().replace(",", "."));
  if (!effort || !weightKg || !(count > 0) || count > MAX_ACTIVITY_MINUTES) return null;
  return `${wholeNumber(activityKcal({ type, minutes: count, effort }, weightKg))} kcal`;
}

// The Log activity sheet's answers as entered. endTimeChosen: the user set the end time, so a change of day keeps it
export type ActivityDraft = {
  type: ActivityType;
  name: string;
  minutes: string;
  effort: Effort | null;
  date: string;
  endedAt: Date;
  endTimeChosen: boolean;
};

export type ActivityDay = { date: string; label: string };

// The days an Activity can be logged for, as the server counts them: today and the 6 before, newest first
export const activityDays = (now: Date, timeZone: string): ActivityDay[] =>
  loggableDates(now, timeZone).map((date, i) => ({
    date,
    label: i === 0 ? "Today" : i === 1 ? "Yesterday" : weekdayLabel(atTime(date, 12, 0)),
  }));

// A local date at a time of day on the phone's clock
function atTime(date: string, hours: number, minutes: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year!, month! - 1, day!, hours, minutes);
}

const isToday = (date: string, now: Date) => atTime(date, 0, 0).toDateString() === now.toDateString();

// Spec #246 story 7: now for today, 6 pm for an earlier day
const defaultEnd = (date: string, now: Date) => (isToday(date, now) ? new Date(now) : atTime(date, 18, 0));

export const newActivityDraft = (now: Date, timeZone: string): ActivityDraft => {
  const date = activityDays(now, timeZone)[0]!.date;
  return {
    type: "run",
    name: "",
    minutes: "",
    effort: null,
    date,
    endedAt: defaultEnd(date, now),
    endTimeChosen: false,
  };
};

// An edit starts from the Activity as logged, its end time as chosen
export const draftOf = (activity: Activity): ActivityDraft => ({
  type: activity.type,
  name: activity.name ?? "",
  minutes: String(activity.minutes),
  effort: activity.effort,
  date: activity.date,
  endedAt: new Date(activity.endedAt),
  endTimeChosen: true,
});

// Another day: its default end, or the end time the user chose on that day
export function withDay(draft: ActivityDraft, date: string, now: Date): ActivityDraft {
  const endedAt = draft.endTimeChosen
    ? atTime(date, draft.endedAt.getHours(), draft.endedAt.getMinutes())
    : defaultEnd(date, now);
  return { ...draft, date, endedAt };
}

// The end time the user picked, on the draft's day
export const withEndTime = (draft: ActivityDraft, time: Date): ActivityDraft => ({
  ...draft,
  endedAt: atTime(draft.date, time.getHours(), time.getMinutes()),
  endTimeChosen: true,
});

export type ActivityErrors = Partial<Record<"name" | "minutes" | "effort" | "endedAt", string>>;

// The Activity to log, logged now, or what's wrong with each answer by field
export function activityAnswers(
  draft: ActivityDraft,
  { id, now }: { id: string; now: Date },
): { activity: Activity } | { errors: ActivityErrors } {
  const name = draft.name.trim();
  const minutes = draft.minutes.trim() === "" ? undefined : Number(draft.minutes.replace(",", "."));
  const parsed = ActivityUpload.safeParse({
    id,
    type: draft.type,
    ...(isNamedActivityType(draft.type) && name !== "" && { name }),
    minutes,
    effort: draft.effort ?? undefined,
    date: draft.date,
    endedAt: draft.endedAt.toISOString(),
    loggedAt: now.toISOString(),
  });
  if (parsed.success) return { activity: parsed.data };
  const errors: ActivityErrors = {};
  for (const { path, message } of parsed.error.issues) {
    const field = path[0];
    if (field === "name" || field === "endedAt") errors[field] ??= message;
    if (field === "minutes") errors.minutes ??= minutes === undefined ? "Give the minutes" : message;
    if (field === "effort") errors.effort ??= "Pick how hard it was";
  }
  // The schema's checks across fields run only once each field is right, so these are said here too
  if (isNamedActivityType(draft.type) && name === "") errors.name ??= "Name it";
  if (draft.endedAt > now) errors.endedAt ??= "The end can't be in the future";
  return { errors };
}
