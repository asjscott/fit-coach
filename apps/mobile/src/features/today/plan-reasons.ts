import { dayBefore } from "@fit/engines";
import {
  MUSCLE_GROUPS,
  muscleGroupsOf,
  type Muscle,
  type MuscleGroup,
  type PlanReason,
  type ProgressionChange,
} from "@fit/shared";
import { inWords } from "../../utils/in-words";
import { exerciseName } from "../workouts/library";
import { weekdayLabel } from "../workouts/format";
import { localDateText } from "../workouts/local-date-time";

const GROUP_NAMES: Record<MuscleGroup, { name: string; plural: boolean }> = {
  legs: { name: "Legs", plural: true },
  back: { name: "Back", plural: false },
  chest: { name: "Chest", plural: false },
  shoulders: { name: "Shoulders", plural: true },
  core: { name: "Core", plural: false },
};

// The order Today puts them in, its card showing the first
const ORDER: PlanReason["code"][] = ["recovering", "budget-met", "behind"];

// The Muscles in a group, named on their own when only some of the group is recovering
const MUSCLE_NAMES: Partial<Record<Muscle, { name: string; plural: boolean }>> = {
  quads: { name: "Quads", plural: true },
  hamstrings: { name: "Hamstrings", plural: true },
  glutes: { name: "Glutes", plural: true },
  lats: { name: "Lats", plural: true },
  upper_back: { name: "Upper Back", plural: false },
};

const isAre = (names: { name: string; plural: boolean }[]) =>
  `${inWords(names.map(({ name }) => name))} ${names.length > 1 || names[0].plural ? "are" : "is"}`;

// "Legs and Back are", or null when none of the Muscles is in a group
function groupsAre(muscles: readonly Muscle[]) {
  const groups = muscleGroupsOf(muscles);
  return groups.length ? isAre(groups.map((group) => GROUP_NAMES[group])) : null;
}

// "Quads and Back are": a group's name when all of it is recovering, else the Muscles of it that are (FA1: a run holds
// back quads, not hamstrings or glutes). Null when none of the Muscles is in a group
function musclesAre(muscles: readonly Muscle[]) {
  const names = muscleGroupsOf(muscles).flatMap((group) => {
    const inGroup = MUSCLE_GROUPS[group].filter((muscle) => muscles.includes(muscle));
    const whole = inGroup.length === MUSCLE_GROUPS[group].length;
    return whole ? [GROUP_NAMES[group]] : inGroup.flatMap((muscle) => MUSCLE_NAMES[muscle] ?? []);
  });
  return names.length ? isAre(names) : null;
}

// Which day the plan is read for: Today's card, or the Day Summary's "Tomorrow:" line in the evening
export type PlanDay = "today" | "tomorrow";

// The day of a date in the user's timezone: today, yesterday, or its weekday, as fatigue lasts less than a week. Read
// for tomorrow there's no "yesterday", which would mean today to tomorrow and yesterday to the reader, so an earlier
// day goes by its weekday
function dayOf(date: string, now: Date, planDay: PlanDay) {
  const today = localDateText(now);
  if (date === today) return "today";
  if (planDay === "today" && date === dayBefore(today)) return "yesterday";
  return weekdayLabel(new Date(`${date}T12:00:00`));
}

function line(reason: PlanReason, now: Date, planDay: PlanDay) {
  switch (reason.code) {
    case "recovering": {
      const groups = musclesAre(reason.muscles);
      return groups && `${groups} recovering from ${dayOf(reason.lastSetOn, now, planDay)}.`;
    }
    case "budget-met":
      return "This week's work is done. This one's extra.";
    case "behind": {
      const groups = groupsAre(reason.muscles);
      return groups && `${groups} furthest behind this week.`;
    }
  }
}

// Names whose first word keeps its capital mid-sentence
const PROPER_WORDS = new Set(["Bulgarian", "Romanian", "Nordic"]);

// An Exercise's name as more than one of it, mid-sentence: "decline push-ups", "Bulgarian split squats"
function pluralName(slug: string) {
  const name = exerciseName(slug);
  const [first = ""] = name.split(" ");
  const sentenceCase = PROPER_WORDS.has(first) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  if (/[^aeiou]y$/.test(sentenceCase)) return `${sentenceCase.slice(0, -1)}ies`;
  if (/(s|x|ch|sh)$/.test(sentenceCase)) return `${sentenceCase}es`;
  return `${sentenceCase}s`;
}

// Why progression changed the Working Level of the Exercise planned as slug since it was last done (#132), shown under
// the Exercise; null when nothing changed. An outgrown level is planned as its harder variant or a hold, so it's never
// shown as it is
export function progressionChangeLine(change: ProgressionChange | undefined, slug: string): string | null {
  switch (change?.code) {
    case "target-up":
      return "More reps: every Set reached the target.";
    case "seconds-up":
      return "More seconds: every Set reached the target.";
    case "load-up":
      return "Heavier: every Set reached the top of the range.";
    case "new-base":
      return "From the weight you lifted last time.";
    case "load-down":
      return "Lighter: the last two times fell short of the target.";
    case "target-down":
      return "Fewer: the last two times fell short of the target.";
    case "harder-variant":
      return `Ready for ${pluralName(slug)}.`;
    case "held-at-top":
      return "Held at the top: no heavier weight or harder variant here.";
    case "rpe-10":
      return "Held: your last Set was RPE 10, all you had.";
    case "outgrown":
    case undefined:
      return null;
  }
}

// Why the Coach planned this Workout, one line per reason in the order recovering, budget met, behind, worded as read
// now for the plan's day. Nothing for a plan stored before reasons
export const planReasonLines = (
  reasons: readonly PlanReason[] | undefined,
  now: Date,
  planDay: PlanDay = "today",
): string[] =>
  [...(reasons ?? [])]
    .sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code))
    .flatMap((reason) => line(reason, now, planDay) ?? []);
