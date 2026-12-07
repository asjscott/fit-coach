import { z } from "zod";
import { LoadType } from "./exercises";
import { PlannedExercise } from "./planned-workouts";
import { BodyProfile } from "./user";

// Each Set records when it was logged; values are per side for a one-sided Exercise
const loggedAt = z.iso.datetime();
// How hard the Set felt (GLOSSARY.md): only Assessment Workouts ask for it so far
export const RPE_SCALE = [6, 7, 8, 9, 10] as const;
const rpe = z
  .number()
  .int("RPE must be a whole number")
  .min(RPE_SCALE[0], "RPE goes from 6 to 10")
  .max(RPE_SCALE[RPE_SCALE.length - 1], "RPE goes from 6 to 10");
const count = (name: string) =>
  z.number().int(`${name} must be a whole number`).positive(`${name} must be more than 0`);

export const Set = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("external"),
    // Exact, not stepped: a load entered in pounds is kept as its exact kg
    kg: z.number().positive("Weight must be more than 0"),
    reps: count("Reps"),
    rpe: rpe.optional(),
    loggedAt,
  }),
  z.object({ kind: z.literal("bodyweight"), reps: count("Reps"), rpe: rpe.optional(), loggedAt }),
  z.object({ kind: z.literal("timed"), seconds: count("Seconds"), rpe: rpe.optional(), loggedAt }),
  // A carry's (#236): the load, per hand for a two-handed carry, carried for this many seconds
  z.object({
    kind: z.literal("carried"),
    kg: z.number().positive("Weight must be more than 0"),
    seconds: count("Seconds"),
    rpe: rpe.optional(),
    loggedAt,
  }),
]);
export type Set = z.infer<typeof Set>;

// What the user enters for a Set; the Logbook adds loggedAt
export type SetValues = Set extends infer S ? (S extends Set ? Omit<S, "loggedAt"> : never) : never;

// Which Assessment Workout (GLOSSARY.md) a Workout is; absent on any other Workout. "single" is the only one started
// since #186: A and B are the old pair, still stored, pending or in progress
export const AssessmentMarker = z.enum(["single", "A", "B"]);
export type AssessmentMarker = z.infer<typeof AssessmentMarker>;

// The Load Type is a snapshot, so the server can check Sets without knowing the library.
// The slug is checked for shape only: the phone's library and the server's can drift apart
const workoutExerciseFields = {
  slug: z.string().regex(/^[a-z0-9-]+$/),
  loadType: LoadType,
};

const setsMatchLoadType = (workoutExercise: { loadType: LoadType; sets: Set[] }) =>
  workoutExercise.sets.every((set) => set.kind === workoutExercise.loadType);
const setsMatchLoadTypeError = { error: "Every Set must match its Workout Exercise's Load Type" };

// Other unknown fields are dropped, but a finished Workout can't carry the In-progress Workout's Previous Sets (ADR 0002)
export const WorkoutExercise = z
  .object({
    ...workoutExerciseFields,
    sets: z.array(Set).min(1),
    previousSets: z.never({ error: "A finished Workout can't carry Previous Sets" }).optional(),
  })
  .refine(setsMatchLoadType, setsMatchLoadTypeError);
export type WorkoutExercise = z.infer<typeof WorkoutExercise>;

// A PR (GLOSSARY.md) the server found on a Workout's upload, one per Exercise: the new best and the one it beat. e1rm
// and load are kg (load being the heaviest for 8 reps, on a weighted Ballistic Exercise); reps and seconds are a Set's
export const PrMeasure = z.enum(["e1rm", "load", "reps", "seconds"]);
export type PrMeasure = z.infer<typeof PrMeasure>;
export const Pr = z.object({
  slug: workoutExerciseFields.slug,
  measure: PrMeasure,
  best: z.number().positive(),
  previous: z.number().positive(),
});
export type Pr = z.infer<typeof Pr>;

// The Planned Workout a Workout was started from, kept however its Exercises change. Absent on a Manual Workout
const plannedWorkoutId = z.uuid().optional();

// How hard a Workout was, asked at Finish (spec #246 story 42): 0 to 10, whole numbers, CR-10's scale
export const HOW_HARD_MAX = 10;
export const HowHard = z.int().min(0).max(HOW_HARD_MAX);
export type HowHard = z.infer<typeof HowHard>;

// A finished Workout, as uploaded to and stored on the server; the phone generates the id
export const Workout = z
  .object({
    id: z.uuid(),
    startedAt: z.iso.datetime(),
    endedAt: z.iso.datetime(),
    assessment: AssessmentMarker.optional(),
    plannedWorkoutId,
    workoutExercises: z.array(WorkoutExercise).min(1),
    // How hard it was, 0 to 10 (CR-10), as answered at Finish for its Training Load (ADR 0012). Optional: a skipped
    // answer, a Recovery Workout and a Workout from before the question have none
    howHard: HowHard.optional(),
    // Set by the server once the upload has looked for them, and ignored when a phone sends them
    prs: z.array(Pr).optional(),
  })
  .refine((workout) => Date.parse(workout.endedAt) > Date.parse(workout.startedAt), {
    error: "The end must be after the start",
    path: ["endedAt"],
  });
export type Workout = z.infer<typeof Workout>;

// A Workout not logged live can start on any of the last 7 days (#129)
export const PAST_WORKOUT_DAYS = 7;
const PAST_WORKOUT_MS = PAST_WORKOUT_DAYS * 24 * 60 * 60 * 1000;

// When a Workout's latest Set was logged: when it was logged, even for a Workout logged afterwards for an earlier day
export const lastLoggedAt = ({ workoutExercises }: Pick<Workout, "workoutExercises">) =>
  Math.max(...workoutExercises.flatMap(({ sets }) => sets.map(({ loggedAt }) => Date.parse(loggedAt))));

// A Workout lasts at most 6 hours (#152)
export const MAX_WORKOUT_HOURS = 6;
const MAX_WORKOUT_MS = MAX_WORKOUT_HOURS * 60 * 60 * 1000;

// A Workout as finished on the phone and uploaded: its start no more than 7 days before its last Set, and its end no
// more than 6 hours after its start. The 7 days count from the Sets rather than the clock, so a Pending Workout
// uploading late is never refused. Only new Workouts are held to these, so History never fails on a Workout stored
// before the rules
export const WorkoutUpload = Workout.refine(
  (workout) => lastLoggedAt(workout) - Date.parse(workout.startedAt) <= PAST_WORKOUT_MS,
  { error: `The start can't be more than ${PAST_WORKOUT_DAYS} days ago`, path: ["startedAt"] },
).refine((workout) => Date.parse(workout.endedAt) - Date.parse(workout.startedAt) <= MAX_WORKOUT_MS, {
  error: `A Workout can last at most ${MAX_WORKOUT_HOURS} hours`,
  path: ["endedAt"],
});

// Previous Sets (GLOSSARY.md, ADR 0002): the Sets of one Exercise from the user's most recent Workout that
// included it, with that Workout's times so a newer Pending Workout can beat it
export const PreviousSets = z.object({
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
  sets: z.array(Set).min(1),
});
export type PreviousSets = z.infer<typeof PreviousSets>;

// GET /workouts/previous-sets?slug=goblet-squat answers with PreviousSets, or null when no Workout has the Exercise
export const PreviousSetsQuery = z.object({ slug: workoutExerciseFields.slug });
export type PreviousSetsQuery = z.infer<typeof PreviousSetsQuery>;

// The Workout being logged, saved on the phone after every change and never uploaded as is.
// Workout Exercises carry a phone id so the same Exercise can be added twice, and may carry read-only
// snapshots of their Previous Sets and of what the plan set for them, superset included, both dropped at Finish
export const InProgressWorkout = z.object({
  id: z.uuid(),
  startedAt: z.iso.datetime(),
  assessment: AssessmentMarker.optional(),
  // An Assessment Workout's first suggested loads come from the profile it started with, not a later edit
  bodyProfile: BodyProfile.optional(),
  // A Manual Workout logged afterwards (#129): when it was done, on an earlier day in the last 7. startedAt stays when
  // logging began, so the clock and the forgotten check follow the logging; Finish starts the times here
  pastStart: z.iso.datetime().optional(),
  plannedWorkoutId,
  // Its plan was built for the deload week, so its targets are one number (#183). Dropped at Finish
  deloadWeek: z.boolean().optional(),
  workoutExercises: z.array(
    z
      .object({
        id: z.string(),
        ...workoutExerciseFields,
        sets: z.array(Set),
        previousSets: PreviousSets.optional(),
        // An Assessment Workout's test the user passed over; logging a Set takes it off. Dropped at Finish
        skipped: z.boolean().optional(),
        planned: PlannedExercise.pick({ sets: true, target: true })
          .extend({
            // The id of the Workout Exercise it's paired with in a superset (#96), both ways
            supersetWith: z.string().optional(),
          })
          .optional(),
      })
      .refine(setsMatchLoadType, setsMatchLoadTypeError),
  ),
});
export type InProgressWorkout = z.infer<typeof InProgressWorkout>;
export type InProgressWorkoutExercise = InProgressWorkout["workoutExercises"][number];

// A page of History from GET /workouts, newest first (ties on start broken by id, highest
// first). To load older Workouts, pass the startedAt and id of the last Workout received
// as before and beforeId, so Workouts that started at the same moment are never skipped
export const WorkoutsQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    before: z.iso.datetime().optional(),
    beforeId: z.uuid().optional(),
  })
  .refine((query) => query.beforeId === undefined || query.before !== undefined, {
    error: "beforeId needs before",
    path: ["beforeId"],
  });
export type WorkoutsQuery = z.infer<typeof WorkoutsQuery>;
