import { z } from "zod";
import { LocalDate } from "./check-in";

// What an Activity (GLOSSARY.md) was: training done outside the app. Walking isn't one: the Activity Level covers it
export const ActivityType = z.enum(["run", "ride", "hike", "swim", "sport", "other"]);
export type ActivityType = z.infer<typeof ActivityType>;
export const ACTIVITY_TYPES = ActivityType.options;

// Only these are named by the user ("football", "yoga"); the others are named by their type
export const NAMED_ACTIVITY_TYPES: readonly ActivityType[] = ["sport", "other"];
export const isNamedActivityType = (type: ActivityType) => NAMED_ACTIVITY_TYPES.includes(type);

// How hard an Activity was, by the talk test (GLOSSARY.md, ADR 0012)
export const Effort = z.enum(["easy", "moderate", "hard"]);
export type Effort = z.infer<typeof Effort>;
export const EFFORTS = Effort.options;

// An Activity lasts at most 10 hours
export const MAX_ACTIVITY_MINUTES = 600;

export const ACTIVITY_NAME_MAX = 60;

// What the user enters for an Activity, the same for a new one and an edit. The local date is the day it counts for;
// endedAt is the moment it ended, from which its Fatigue fades (#248)
const activityFields = {
  type: ActivityType,
  name: z
    .string()
    .trim()
    .min(1, "Name it")
    .max(ACTIVITY_NAME_MAX, `At most ${ACTIVITY_NAME_MAX} characters`)
    .optional(),
  minutes: z
    .number()
    .int("Minutes must be a whole number")
    .positive("Minutes must be more than 0")
    .max(MAX_ACTIVITY_MINUTES, `At most ${MAX_ACTIVITY_MINUTES} minutes`),
  effort: Effort,
  date: LocalDate,
  endedAt: z.iso.datetime(),
};

// A sport or other Activity needs its name; the other types never keep one
const namedWhenItMustBe = <T extends { type: ActivityType; name?: string }>(schema: z.ZodType<T>) =>
  schema.refine((activity) => !isNamedActivityType(activity.type) || activity.name !== undefined, {
    error: "Name it",
    path: ["name"],
  });

// An Activity as stored on the server and in History (ADR 0012). The phone generates the id, which makes a retried
// upload idempotent, as for Workouts. loggedAt is when the user logged it: the loggable days count back from it, so a
// Pending Activity uploading late is never refused
export const Activity = namedWhenItMustBe(z.object({ id: z.uuid(), ...activityFields, loggedAt: z.iso.datetime() }));
export type Activity = z.infer<typeof Activity>;

// The end can't be after a moment: when it was logged, or now for an edit
export const endsBy = (activity: Pick<Activity, "endedAt">, moment: string | Date) =>
  Date.parse(activity.endedAt) <= new Date(moment).getTime();

// POST /activities: a new Activity, ended no later than it was logged
export const ActivityUpload = Activity.refine((activity) => endsBy(activity, activity.loggedAt), {
  error: "The end can't be in the future",
  path: ["endedAt"],
});
export type ActivityUpload = z.infer<typeof ActivityUpload>;

// PUT /activities/:id: the whole Activity as edited. The day must be loggable now, and the end not in the future
export const ActivityChange = namedWhenItMustBe(z.object(activityFields));
export type ActivityChange = z.infer<typeof ActivityChange>;

// GET /activities pages as GET /workouts does, newest first by endedAt: pass the last Activity's endedAt and id as
// before and beforeId for the next page
export const ActivitiesQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    before: z.iso.datetime().optional(),
    beforeId: z.uuid().optional(),
  })
  .refine((query) => query.beforeId === undefined || query.before !== undefined, {
    error: "beforeId needs before",
    path: ["beforeId"],
  });
export type ActivitiesQuery = z.infer<typeof ActivitiesQuery>;
