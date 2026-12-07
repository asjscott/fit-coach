import { z } from "zod";
import { ACTIVITY_NAME_MAX, ActivityType, Effort, MAX_ACTIVITY_MINUTES } from "./activities";
import { LocalDate } from "./check-in";
import { Food, PortionChoice } from "./food";
import { Meal } from "./food-entry";

// GET /tell-the-coach: whether the box shows. It doesn't when the API has no Gemini key, which the phone never sees
export const TellTheCoachStatus = z.object({ available: z.boolean() });
export type TellTheCoachStatus = z.infer<typeof TellTheCoachStatus>;

// POST /tell-the-coach: what the user ate and did, in their own words, and today's date on the phone, which
// "yesterday" counts back from. Words only, never photos
export const TellTheCoach = z.object({ text: z.string().trim().min(1).max(500), today: LocalDate });
export type TellTheCoach = z.infer<typeof TellTheCoach>;

// One food the Coach understood from the words: its day (today or yesterday), meal and portion. Nothing is logged until
// the user confirms it, which posts it to POST /days/:date/food-entries as an ordinary Food Entry
export const FoodProposal = z.object({ date: LocalDate, meal: Meal, food: Food, portion: PortionChoice });
export type FoodProposal = z.infer<typeof FoodProposal>;

// What the Coach guessed for an Activity because the words didn't say it ("ran 10k": about 55 minutes, Moderate)
export const GuessedActivityField = z.enum(["minutes", "effort"]);
export type GuessedActivityField = z.infer<typeof GuessedActivityField>;

// One Activity the Coach understood from the words (spec #246 stories 13 to 17): its type, a name for a sport or other,
// minutes, Effort, day (today or yesterday) and, when the words gave one, the local time it ended ("after work" is
// 18:00, "this morning" 08:00). Without one, the phone ends it as the Log activity sheet would: now for today, 6 pm for
// an earlier day. A sport or other the words didn't name has no name, which the confirm screen asks for. Nothing is
// logged until the user confirms it, which logs it as an ordinary Activity
export const ActivityProposal = z.object({
  type: ActivityType,
  name: z.string().trim().min(1).max(ACTIVITY_NAME_MAX).optional(),
  minutes: z.number().int().positive().max(MAX_ACTIVITY_MINUTES),
  effort: Effort,
  date: LocalDate,
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  guessed: z.array(GuessedActivityField),
});
export type ActivityProposal = z.infer<typeof ActivityProposal>;

// What the Coach understood, each list in the order it was said: the foods as `proposals`, and the Activities. Either
// is empty when the words held none
export const CoachProposals = z.object({
  proposals: z.array(FoodProposal),
  activities: z.array(ActivityProposal),
});
export type CoachProposals = z.infer<typeof CoachProposals>;
