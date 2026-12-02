import { z } from "zod";

// What the user's Weigh-ins and Food Entries say they burn in kcal a day (GLOSSARY.md, ADR 0010), or why they say
// nothing yet: too few Weigh-ins (so many so far), under 3 weeks between the first and last, food logged on under 80%
// of those days, or a value too far from the Activity Level's estimate to trust
export const MeasuredTdee = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("value"), kcal: z.number().int() }),
  z.object({ kind: z.literal("not_enough_weigh_ins"), weighIns: z.number().int(), needed: z.number().int() }),
  z.object({ kind: z.literal("under_3_weeks"), days: z.number().int() }),
  z.object({ kind: z.literal("under_80_percent_logged"), loggedDays: z.number().int(), days: z.number().int() }),
  // The value it would have been, and the estimate it was too far from
  z.object({ kind: z.literal("outside_guard"), kcal: z.number().int(), estimateKcal: z.number().int() }),
]);
export type MeasuredTdee = z.infer<typeof MeasuredTdee>;

// Where the user's Daily Targets start from, as GET /user reports it. `measuredTdee` is as of the latest week's
// Weigh-in. `startingKcal` is the kcal a day today's targets take the Goal's adjustment from: Measured TDEE once the
// weekly steps reach it, the Activity Level's `estimateKcal` without one, and somewhere between while stepping.
// `awaitingWeighIn` before any Weigh-in has moved the targets (data logged before Measured TDEE began): `measuredTdee`
// is then as the data says now, and the targets stay on the estimate until the next Weigh-in
export const TargetsStart = z.object({
  measuredTdee: MeasuredTdee,
  estimateKcal: z.number().int(),
  startingKcal: z.number().int(),
  awaitingWeighIn: z.boolean(),
});
export type TargetsStart = z.infer<typeof TargetsStart>;
