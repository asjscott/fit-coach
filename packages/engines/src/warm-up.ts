import type { InjuryTag, Pattern } from "@fit/shared";
import { exerciseBySlug } from "./data/exercises";
import { isAvailable, isSafeFor, type ProfileWithLoads } from "./equipment";
import type { Hold } from "./hold-timer";
import { sidesOf } from "./recovery-workout";

// The warm-up at the start of a Workout (#240): moving moves, guided as Mobility is but with 5 s between them, and
// nothing logged. Workout Length already counts 5 minutes of it (GLOSSARY.md, Workout Length)

export const WARM_UP_CHANGE_SECONDS = 5;
// What the moves fill, and how far past it the last may go
const WARM_UP_SECONDS = 300;
const ENOUGH_SECONDS = 280;
const MOST_SECONDS = 330;
const MOST_MOVES = 8;

type Focus = "lower" | "upper" | "full";

// Every move there is, by what it warms up, and how long it's done each side: about 30 to 40 s a move. The dynamic
// Recovery Exercises and the Warm-up Exercises; never a static stretch, as long holds are a poor warm-up for lifting
const MOVES: readonly { slug: string; focus: Focus; seconds: number }[] = [
  { slug: "cat-cow", focus: "full", seconds: 35 },
  { slug: "worlds-greatest-stretch", focus: "full", seconds: 20 },
  { slug: "leg-swings", focus: "lower", seconds: 20 },
  { slug: "warm-up-squats", focus: "lower", seconds: 35 },
  { slug: "hip-hinges", focus: "lower", seconds: 35 },
  { slug: "ankle-rocks", focus: "lower", seconds: 20 },
  { slug: "90-90-switch", focus: "lower", seconds: 35 },
  { slug: "arm-circles", focus: "upper", seconds: 35 },
  { slug: "wall-slides", focus: "upper", seconds: 35 },
  { slug: "warm-up-band-pull-aparts", focus: "upper", seconds: 35 },
];

const FOCUS_OF: Partial<Record<Pattern, Focus>> = { squat: "lower", hinge: "lower", push: "upper", pull: "upper" };

// A move of the warm-up: its seconds are per side
export type WarmUpMove = { slug: string; seconds: number; sides: 1 | 2 };

export type WarmUpOptions = {
  // The Workout's Exercises, whose Patterns it warms up for
  slugs: readonly string[];
  equipmentProfile: ProfileWithLoads;
  injuries: readonly InjuryTag[];
};

const moveSeconds = ({ seconds, sides }: WarmUpMove) => sides * (WARM_UP_CHANGE_SECONDS + seconds);

export const warmUpSeconds = (moves: readonly WarmUpMove[]) => moves.reduce((sum, move) => sum + moveSeconds(move), 0);

// How the guided flow times a move: 5 s to get into position before each side, then the move to its end
export const warmUpHold = ({ seconds, sides }: WarmUpMove): Hold => ({
  leadInSeconds: WARM_UP_CHANGE_SECONDS,
  sides,
  ends: "at-target",
  target: { min: seconds },
});

// The warm-up for a Workout, in the order to do it: a full-body move first, then moves for the hips and ankles (squat
// and hinge) and the shoulders and upper back (push and pull), shared out as the Workout's Patterns are, until about 5
// minutes. A Workout of one half has the other's moves only once its own run out; one with no Exercises yet, both
// halves alike. Only moves the user's Equipment and injuries allow
export function warmUpMoves({ slugs, equipmentProfile, injuries }: WarmUpOptions): WarmUpMove[] {
  const weight: Record<Focus, number> = { lower: 0, upper: 0, full: 0 };
  for (const slug of slugs)
    for (const { pattern, credit } of exerciseBySlug(slug)?.patterns ?? []) {
      const focus = FOCUS_OF[pattern];
      if (focus && credit >= 0.5) weight[focus] += 1;
    }
  if (!weight.lower && !weight.upper) Object.assign(weight, { lower: 1, upper: 1 });

  const left = MOVES.flatMap(({ slug, focus, seconds }) => {
    const exercise = exerciseBySlug(slug);
    if (!exercise || !isAvailable(exercise, equipmentProfile) || !isSafeFor(exercise, [...injuries])) return [];
    return [{ focus, move: { slug, seconds, sides: sidesOf(exercise) } }];
  });
  const chosen: WarmUpMove[] = [];
  const picked: Record<Focus, number> = { lower: 0, upper: 0, full: 0 };
  type Left = (typeof left)[number];
  const take = (next: Left) => {
    left.splice(left.indexOf(next), 1);
    chosen.push(next.move);
    picked[next.focus] += 1;
  };

  const firstFull = left.find(({ focus }) => focus === "full");
  if (firstFull) take(firstFull);
  while (warmUpSeconds(chosen) < ENOUGH_SECONDS && chosen.length < MOST_MOVES) {
    // The half furthest behind its share, of those with moves left; once they run out, whatever is left
    const due = (["lower", "upper"] as const)
      .filter((focus) => weight[focus] > 0 && left.some((move) => move.focus === focus))
      .sort((a, b) => picked[a] / weight[a] - picked[b] / weight[b])[0];
    const fits = left.filter(({ move }) => warmUpSeconds([...chosen, move]) <= MOST_SECONDS);
    const next = fits.find(({ focus }) => focus === due) ?? fits.find(({ focus }) => focus === "full") ?? fits[0];
    if (!next) break;
    take(next);
  }
  return chosen;
}

// The warm-up's total time, near enough for its card: "Warm up · 5 min"
export const WARM_UP_MINUTES = Math.round(WARM_UP_SECONDS / 60);
