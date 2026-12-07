import { GOAL_VERDICT_WORDS, RANGE_STATE_WORDS, weekDates } from "@fit/engines";
import { type GoalVerdict, inUnitToStep, type WeekAverage, type WeekSummary, type WeightUnit } from "@fit/shared";
import { muscleLabel } from "../exercises/labels";
import { percent } from "../progress/goal-check";
import { wholeNumber } from "../nutrition/format";
import { prLabel, setTargetLabel } from "../workouts/format";
import { exerciseName } from "../workouts/library";
import { signed } from "../../utils/signed";

// The Week Summary screen's parts (prototype variant B, "Scorecard"). A part the week has no data for is left out

export type Tone = "text" | "success" | "accent" | "warning" | "danger";

export type WeekSummaryTile = { big: string; label: string; tone: Tone };

// How an average against its range is coloured, on the card's bars and the screen's tiles
export const RANGE_STATE_TONES = {
  below: "warning",
  in: "success",
  over: "danger",
} as const satisfies Record<WeekAverage["state"], Tone>;

// How the Goal Check's verdict is coloured, on the card's row and the screen's tile (spec #226 stories 38 and 39)
export const GOAL_VERDICT_TONES = {
  on_track: "success",
  slower: "warning",
  faster: "warning",
  wrong_way: "danger",
} as const satisfies Record<GoalVerdict, Tone>;

// A week's Conditioning Minutes are a success once they reach their budget, on its tile and its bar
export const conditioningTone = ({ minutes, budget }: NonNullable<WeekSummary["conditioning"]>) =>
  minutes >= budget ? ("success" as const) : ("accent" as const);

function readinessLabel({ average, previous }: NonNullable<WeekSummary["readiness"]>) {
  if (previous === undefined) return "Readiness";
  const change = Math.round((average - previous) * 10) / 10;
  if (!change) return "Readiness · same as the week before";
  return `Readiness · ${change > 0 ? "↑" : "↓"} ${Math.abs(change).toLocaleString()}`;
}

// The tiles, in order: Workouts, the Weekly Streak, the Conditioning Minutes, kcal and protein a day, the change in
// weekly average weight, the Goal Check's rate and verdict, and Readiness
export function weekSummaryTiles(summary: WeekSummary, unit: WeightUnit): WeekSummaryTile[] {
  const { workouts, streak, conditioning, kcal, protein, weighIn, goalCheck, readiness } = summary;
  const tiles: WeekSummaryTile[] = [
    {
      big: `${workouts.done}/${workouts.planned}`,
      label: "Workouts",
      tone: workouts.done >= workouts.planned ? "success" : "accent",
    },
  ];
  if (streak) tiles.push({ big: `🔥 ${streak}`, label: "Weekly Streak", tone: "text" });
  if (conditioning) {
    tiles.push({
      big: `${wholeNumber(conditioning.minutes)}/${conditioning.budget}`,
      label: "Conditioning Minutes",
      tone: conditioningTone(conditioning),
    });
  }
  if (kcal) {
    tiles.push({
      big: wholeNumber(kcal.average),
      label: `kcal a day · ${RANGE_STATE_WORDS[kcal.state]}`,
      tone: RANGE_STATE_TONES[kcal.state],
    });
  }
  if (protein) {
    tiles.push({
      big: `${wholeNumber(protein.average)} g`,
      label: `protein a day · ${RANGE_STATE_WORDS[protein.state]}`,
      tone: RANGE_STATE_TONES[protein.state],
    });
  }
  if (weighIn) {
    const change = inUnitToStep(weighIn.changeKg, unit, 0.1);
    tiles.push({ big: `${signed(change)} ${unit}`, label: "since the week before", tone: "text" });
  }
  if (goalCheck) {
    const { verdict, percentPerWeek } = goalCheck;
    tiles.push({
      big: `${percent(percentPerWeek)}%`,
      label: `a week · ${GOAL_VERDICT_WORDS[verdict].toLowerCase()}`,
      tone: GOAL_VERDICT_TONES[verdict],
    });
  }
  if (readiness) {
    tiles.push({ big: readiness.average.toLocaleString(), label: readinessLabel(readiness), tone: "text" });
  }
  return tiles;
}

// The Weekly Budget's card: how many Muscles met it and the ones short, or on a deload week that it's lighter on
// purpose. Null with no Workouts
export function budgetPart({ weeklyBudget, deload }: WeekSummary): { title: string; short: string[] } | null {
  if (!weeklyBudget) return null;
  if (deload) return { title: "Deload: lighter on purpose", short: [] };
  const { met, muscles, short } = weeklyBudget;
  return {
    title: `Weekly Budget · ${met} of ${muscles} met`,
    short: short.map(({ muscle, sets, budget }) => `${muscleLabel(muscle)} ${sets.toLocaleString()}/${budget}`),
  };
}

// A PR reads as its name over what it beat; a move as the Exercise beside its new level
export type ProgressRow = { kind: "pr" | "move"; left: string; right: string; tone: Tone };

// The week's PRs, then the Exercises whose Working Level moved, with the level now. A level moves down only after a
// second Miss in a row
export function progressRows({ prs = [], moves = [] }: WeekSummary, unit: WeightUnit): ProgressRow[] {
  return [
    ...prs.map((pr): ProgressRow => ({
      kind: "pr",
      left: `⭐ PR · ${exerciseName(pr.slug)}`,
      right: prLabel(pr, unit),
      tone: "text",
    })),
    ...moves.map(({ slug, direction, level }): ProgressRow => {
      const to = setTargetLabel(level, unit);
      return direction === "up"
        ? { kind: "move", left: exerciseName(slug), right: `↑ ${to}`, tone: "success" }
        : { kind: "move", left: exerciseName(slug), right: `↓ back to ${to}, missed twice`, tone: "warning" };
    }),
  ];
}

export type DayBar = {
  day: string;
  date: string;
  // Null for a day with no food logged
  kcal: number | null;
  tone: Tone | null;
  // Against the week's highest day, 0 to 1
  fill: number;
};

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_TONES: Record<WeekAverage["state"], Tone> = { below: "accent", in: "success", over: "danger" };

// A bar for each day of the week, Monday to Sunday, coloured by its kcal against its range. Empty with no food logged
export function dayBars({ monday, kcal }: WeekSummary): DayBar[] {
  if (!kcal?.days.length) return [];
  const highest = Math.max(...kcal.days.map((day) => day.kcal), 1);
  return weekDates(monday).map((date, i) => {
    const logged = kcal.days.find((day) => day.date === date);
    return {
      day: DAY_LETTERS[i],
      date,
      kcal: logged?.kcal ?? null,
      tone: logged ? DAY_TONES[logged.state] : null,
      fill: logged ? logged.kcal / highest : 0,
    };
  });
}

// The card with the Coach's advice after 3 weeks off track (spec #226 stories 41 to 48), or once the Goal Weight is
// reached (stories 60 and 61): the offer's question, with Accept and Not now until it's answered, then how it was; or
// the Coach's line on why there's no offer. Null with neither
export type AdviceCard = { title: string; line: string; answerable: boolean; answered?: string };

const OFFER_TITLES = { kcal_down: "Calories", kcal_up: "Calories", switch_to_recomp: "Goal" } as const;

export function adviceCard({ offer, offTrackLine }: WeekSummary): AdviceCard | null {
  if (!offer) return offTrackLine ? { title: "Off track", line: offTrackLine, answerable: false } : null;
  const card = { title: OFFER_TITLES[offer.kind], line: offer.line, answerable: !offer.answer };
  if (!offer.answer) return card;
  // Switching the Goal changes it straight away; declining clears the Goal Weight, so it's never asked again
  if (offer.kind === "switch_to_recomp") {
    const answered =
      offer.answer === "accepted" ? "Accepted: your Goal is now recomp" : "Not now: your Goal Weight is cleared";
    return { ...card, answered };
  }
  if (offer.answer === "not_now") return { ...card, answered: "Not now" };
  const { kcalPercent, kcal } = offer;
  const step =
    kcalPercent && kcal !== undefined ? `: ${kcalPercent.to}% of maintenance, ${wholeNumber(kcal)} kcal` : "";
  return { ...card, answered: `Accepted${step}${step ? ", from the day after" : ""}` };
}
