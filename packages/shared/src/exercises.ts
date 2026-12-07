import { z } from "zod";
import { InjuryTag } from "./user";
import { EquipmentTag } from "./equipment";

export const Pattern = z.enum(["squat", "hinge", "push", "pull", "carry", "core"]);
export type Pattern = z.infer<typeof Pattern>;
export const Muscle = z.enum([
  "quads",
  "hamstrings",
  "glutes",
  "adductors",
  "calves",
  "chest",
  "front_delts",
  "side_delts",
  "rear_delts",
  "lats",
  "upper_back",
  "traps",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "obliques",
  "lower_back",
]);
export type Muscle = z.infer<typeof Muscle>;
// "carried" is a carry's: a load carried for a time (#236)
export const LoadType = z.enum(["external", "bodyweight", "timed", "carried"]);
export type LoadType = z.infer<typeof LoadType>;
// Whether an Exercise of this Load Type, or a Set of this kind, has a load in kg: a weighted one or a carry
export const isLoaded = (loadType: LoadType) => loadType === "external" || loadType === "carried";

// What part of the body a Recovery Exercise loosens
export const RecoveryArea = z.enum(["hips_and_legs", "back_and_spine", "chest_and_shoulders"]);
export type RecoveryArea = z.infer<typeof RecoveryArea>;

export const Exercise = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/), // stable ID, e.g. "goblet-squat"
    name: z.string(),
    // Empty only for a Recovery Exercise, which trains no Pattern
    patterns: z.array(z.object({ pattern: Pattern, credit: z.number().min(0).max(1) })),
    muscles: z.object({ primary: z.array(Muscle).min(1), secondary: z.array(Muscle) }),
    equipmentOptions: z.array(z.array(EquipmentTag)).min(1), // any one option works; [[]] = no equipment
    // How many dumbbells it takes, for one that can be done with them (#181); absent from a collection seeded before it
    dumbbells: z.union([z.literal(1), z.literal(2)]).optional(),
    loadType: LoadType,
    unilateral: z.boolean(),
    ballistic: z.boolean().default(false), // the default covers an exercises collection seeded before this field
    // For a Recovery Workout only: credits nothing and the planner never picks it. Defaults like ballistic
    recovery: z.boolean().default(false),
    // A Warm-up Exercise (#240): a moving warm-up move, for the warm-up at the start of a Workout only. Like a Recovery
    // Exercise it trains no Pattern, credits nothing and is never planned; nor is it logged. Absent means not one
    warmUp: z.boolean().optional(),
    // A hold's area and how long it's held, per side (#197). Every Recovery Exercise but the walk has both and no other
    // Exercise has either; absent from a collection seeded before them
    area: RecoveryArea.optional(),
    holdSeconds: z.number().int().positive().optional(),
    // Done as one Set, like the walk (#109): no rest after it and no Set 2. Defaults like ballistic
    oneSet: z.boolean().default(false),
    secondsPerSet: z.number().int().positive(), // including rest
    regression: z.string().nullable(), // slug of the easier variant
    progression: z.string().nullable(), // slug of the harder variant
    avoidWith: z.array(InjuryTag),
    cues: z.array(z.string()).max(3),
    videoUrl: z.url().nullable(),
  })
  .refine((exercise) => !isTrainingExercise(exercise) || exercise.patterns.length > 0, {
    error: "Only a Recovery or Warm-up Exercise trains no Pattern",
    path: ["patterns"],
  });
export type Exercise = z.infer<typeof Exercise>;

// Trains a Pattern and counts: not a Recovery or Warm-up Exercise, which credit nothing, set no PRs and are never planned
export function isTrainingExercise(exercise: { recovery?: boolean; warmUp?: boolean }) {
  return !exercise.recovery && !exercise.warmUp;
}
