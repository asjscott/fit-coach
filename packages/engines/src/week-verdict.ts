import { inUnitToStep, type GoalVerdict, type TargetsChange, type WeightUnit } from "@fit/shared";
import { RANGE_STATE_WORDS, type RangeState } from "./nutrition-ranges";
import type { LoadJump } from "./training-load";

type Average = RangeState["state"];

// What the Coach's sentence on a Week Summary is picked from (spec #206 story 48). A part with no data is left out
export type WeekVerdictInput = {
  workouts: { done: number; planned: number };
  partWeek: boolean;
  // PRs set that week
  prs: number;
  // The daily averages' range states, absent with no food logged
  kcal?: Average;
  protein?: Average;
  // The weekly average's change since the week with a Weigh-in before, absent without one this week
  weighInChangeKg?: number;
  deload: boolean;
  // The Goal Check's verdict on the weight rate as of the week, and the rate as % of body weight a week; absent with
  // none (spec #226 story 39)
  goalCheck?: { verdict: GoalVerdict; percentPerWeek: number };
  // Weights are said in the user's unit
  unit: WeightUnit;
};

// The Coach's one sentence on the week and the line under it ("A full week, and two PRs.")
export type WeekVerdict = { sentence: string; line: string };

const NUMBER_WORDS = ["no", "a", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const prsInWords = (prs: number) => `${NUMBER_WORDS[prs] ?? prs} ${prs === 1 ? "PR" : "PRs"}`;

const full = ({ workouts }: WeekVerdictInput) => workouts.done >= workouts.planned;

// The sentences, in order: the first that matches the week wins
const TEMPLATES: { matches: (week: WeekVerdictInput) => boolean; sentence: (week: WeekVerdictInput) => string }[] = [
  { matches: (week) => !week.workouts.done && !week.kcal, sentence: () => "A quiet week." },
  { matches: (week) => week.deload, sentence: () => "A deload week, lighter on purpose." },
  { matches: (week) => full(week) && week.prs > 0, sentence: (week) => `A full week, and ${prsInWords(week.prs)}.` },
  { matches: full, sentence: () => "A full week." },
  { matches: (week) => week.prs > 0, sentence: (week) => `A short week, but ${prsInWords(week.prs)}.` },
  { matches: (week) => !week.workouts.done, sentence: () => "No Workouts this week." },
  { matches: (week) => week.partWeek, sentence: () => "A first week to build on." },
  { matches: () => true, sentence: () => "A short week." },
];

function foodClause({ kcal, protein }: WeekVerdictInput): string | null {
  if (!kcal) return null;
  if (kcal === "in" && protein === "in") return "food in range on average";
  if (kcal === "in" && protein === "below") return "calories in range but protein short";
  return `calories ${RANGE_STATE_WORDS[kcal]} on average`;
}

function weightClause({ weighInChangeKg, unit }: WeekVerdictInput): string | null {
  if (weighInChangeKg === undefined) return null;
  const change = inUnitToStep(weighInChangeKg, unit, 0.1);
  if (!change) return "weight steady";
  return `${Math.abs(change).toLocaleString("en")} ${unit} ${change < 0 ? "down" : "up"}`;
}

const VERDICT_WORDS: Record<GoalVerdict, string> = {
  on_track: "on track",
  slower: "slower than planned",
  faster: "faster than planned",
  wrong_way: "going the wrong way",
};

// "on track: 0.7% down a week"
function goalCheckClause({ verdict, percentPerWeek }: NonNullable<WeekVerdictInput["goalCheck"]>) {
  const rate = percentPerWeek
    ? `${Math.abs(percentPerWeek).toLocaleString("en")}% ${percentPerWeek < 0 ? "down" : "up"} a week`
    : "weight steady";
  return `${VERDICT_WORDS[verdict]}: ${rate}`;
}

// The template's sentence with the Goal Check's verdict as its last part, when there is one: "A full week, and two
// PRs." becomes "A full week, two PRs, and on track: 0.7% down a week."
function withGoalCheck(sentence: string, { goalCheck }: WeekVerdictInput) {
  if (!goalCheck) return sentence;
  return `${sentence.slice(0, -1).replace(", and ", ", ")}, and ${goalCheckClause(goalCheck)}.`;
}

// "A, b, and c", the first word capitalised
function clauses(parts: string[]) {
  const listed = parts.length > 2 ? `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}` : parts.join(", and ");
  return `${listed.charAt(0).toUpperCase()}${listed.slice(1)}.`;
}

// The Coach's sentence on the week, from the first template that matches, ending with the Goal Check's verdict when
// there is one, and a line of what happened under it
export function weekVerdict(week: WeekVerdictInput): WeekVerdict {
  const sentence = withGoalCheck(TEMPLATES.find(({ matches }) => matches(week))!.sentence(week), week);
  if (!week.workouts.done && !week.kcal) {
    return { sentence, line: "No Workouts or food logged. A new week starts Monday." };
  }
  const { done, planned } = week.workouts;
  const workouts = full(week) ? "every Workout done" : `${done} of ${planned} Workouts done`;
  const parts = [workouts, foodClause(week), weightClause(week)].filter((part) => part !== null);
  return { sentence, line: clauses(parts) };
}

const kcalWords = (kcal: number) => kcal.toLocaleString("en");

// What the week's Weigh-in did to the targets (spec #214 story 39): how far they moved, and why.
// "Your targets went down 120 kcal: your data says you burn 2,730 a day"
function targetsChangeWords({ why, changeKcal, measuredTdee }: Omit<TargetsChange, "line">): string {
  const moved = `Your targets went ${changeKcal > 0 ? "up" : "down"} ${kcalWords(Math.abs(changeKcal))} kcal`;
  if (measuredTdee.kind === "value") {
    const burn = kcalWords(measuredTdee.kcal);
    return changeKcal
      ? `${moved}: your data says you burn ${burn} a day`
      : `Your targets now start from your data: it says you burn ${burn} a day`;
  }
  const back = changeKcal
    ? `${moved}, back towards your Activity Level's estimate`
    : "Your targets are back on your Activity Level's estimate";
  if (why !== "stopped") return back;
  return measuredTdee.kind === "outside_guard"
    ? `${back}: your data gave ${kcalWords(measuredTdee.kcal)} a day, too far from it to trust`
    : `${back}: your Weigh-ins and food no longer say what you burn`;
}

// The Coach's line on it, ending its sentence, as the Week Summary shows it as it is (TJ1)
export const targetsChangeLine = (change: Omit<TargetsChange, "line">) => `${targetsChangeWords(change)}.`;

// The Week Summary's line on a week whose Training Load jumped past the 4 weeks before's (spec #246 story 49). Advice
// only: it never changes the plan (ADR 0012)
export function loadJumpLine({ percent }: LoadJump): string {
  const jump =
    percent === null
      ? "This week's training came after 4 weeks with none"
      : `This week's Training Load was ${percent}% of your average over the 4 weeks before`;
  return `${jump}. A jump that big is worth easing into: see how you recover before adding more.`;
}
