import { z } from "zod";
import { BandLevel } from "./equipment";

const slug = z.string().regex(/^[a-z0-9-]+$/);

// What a Working Level prescribes, without its progress: a load in kg and target reps, reps, seconds, or a band level
// and reps. Unlike a Set's target, it's the level as stored, so a load can be unrounded (see WorkingLevel)
export const WorkingLevelTarget = z.discriminatedUnion("unit", [
  z.object({ unit: z.literal("kg"), kg: z.number().positive(), reps: z.number().int().positive() }),
  z.object({ unit: z.literal("reps"), reps: z.number().int().positive() }),
  z.object({ unit: z.literal("seconds"), seconds: z.number().positive() }),
  z.object({ unit: z.literal("band"), level: BandLevel, reps: z.number().int().positive() }),
]);
export type WorkingLevelTarget = z.infer<typeof WorkingLevelTarget>;

// What moved a Working Level: progression at a Workout's upload, an Assessment setting it (a retest is an Assessment
// after the first), or the deload week's lighter targets, which last that week (its Monday, a local date)
export const WorkingLevelLogCause = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("workout"), workoutId: z.uuid() }),
  z.object({ kind: z.literal("assessment"), assessmentId: z.uuid(), retest: z.boolean() }),
  z.object({ kind: z.literal("deload"), weekStart: z.iso.date() }),
]);
export type WorkingLevelLogCause = z.infer<typeof WorkingLevelLogCause>;

// One move in the Working Level log (spec #214), which the strength graph draws its Working Level line from. date is
// when the Workout or the Assessment's last Workout started, or the deload week's Monday at midnight in the user's
// timezone. from is null when an Assessment sets a level nothing had stored. The log starts when M12 shipped: no
// back-fill
export const WorkingLevelLogEntry = z.object({
  date: z.iso.datetime(),
  slug,
  from: WorkingLevelTarget.nullable(),
  to: WorkingLevelTarget,
  cause: WorkingLevelLogCause,
});
export type WorkingLevelLogEntry = z.infer<typeof WorkingLevelLogEntry>;
