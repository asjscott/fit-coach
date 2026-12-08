import type { InProgressWorkout, InProgressWorkoutExercise } from "@fit/shared";
import { exerciseBySlug } from "./data/exercises";
import { targetRange, type TargetRange } from "./target-range";

// The time of a hold, worked out from when it began, its pauses and now. Nothing counts ticks, so it stays right while
// the app is in the background. The hold timer of a strength Exercise and the guided flow share it (#195)

export const HOLD_LEAD_IN_SECONDS = 5;

export type Hold = {
  // To get into position before each side, so also what there is to switch sides
  leadInSeconds: number;
  sides: 1 | 2;
} & (
  | // Goes on past its target until the user stops it; none only counts up. A max that isn't past the min is one target.
    // With 2 sides it times side 1 until Stop, then side 2 as a hold of its own, with the seconds side 1 held (#237)
    { ends: "on-stop"; target: TargetRange | null; firstSideSeconds?: number }
    // Ends by itself after the target's min on each side
  | { ends: "at-target"; target: TargetRange }
);

// When a hold began, in ms since the epoch, and its pauses, oldest first; the last has no `to` while paused
export type HoldRun = { startedAt: number; pauses: readonly { from: number; to?: number }[] };

export type HoldState = {
  // "over" is past the bottom of the target, or with no target, still holding; "done" is a hold that ended by itself
  phase: "lead-in" | "hold" | "over" | "done";
  side: 1 | 2;
  // Of the lead-in, or to the bottom of the target; rounded up so it reads 0 only once it's over. 0 in the others
  secondsLeft: number;
  // On this side, rounded down
  secondsHeld: number;
  // At or past the top of a range
  atTop: boolean;
};

// "start" as each side's hold begins, the lead-in over. A hold until Stop cues the bottom and top of its target; one
// that ends at it cues its last 3 seconds, each, and its end
export type HoldCue = { cue: "start" | "bottom" | "top" | "last-seconds" | "end"; side: 1 | 2 };

const LAST_SECONDS = [3, 2, 1];

// A cue this long past, while the app was in the background, isn't given on return
const LATE_CUE_MS = 2000;

export const isHoldPaused = ({ pauses }: HoldRun) => {
  const last = pauses.at(-1);
  return !!last && last.to === undefined;
};

export const pauseHold = (run: HoldRun, now: Date): HoldRun =>
  isHoldPaused(run) ? run : { ...run, pauses: [...run.pauses, { from: now.getTime() }] };

export const resumeHold = (run: HoldRun, now: Date): HoldRun =>
  isHoldPaused(run)
    ? { ...run, pauses: run.pauses.map((pause) => ({ ...pause, to: pause.to ?? now.getTime() })) }
    : run;

// How long it has run, its pauses left out
function elapsedMs({ startedAt, pauses }: HoldRun, now: Date): number {
  const at = now.getTime();
  const paused = pauses.reduce((sum, { from, to = at }) => sum + Math.max(0, Math.min(to, at) - from), 0);
  return Math.max(0, at - startedAt - paused);
}

// Which side it's on and the time into that side's lead-in and hold
function sideAt(hold: Hold, elapsed: number): { side: 1 | 2; ms: number } {
  if (hold.ends === "on-stop") return { side: hold.firstSideSeconds === undefined ? 1 : 2, ms: elapsed };
  if (hold.sides === 1) return { side: 1, ms: elapsed };
  const sideMs = (hold.leadInSeconds + hold.target.min) * 1000;
  return elapsed < sideMs ? { side: 1, ms: elapsed } : { side: 2, ms: elapsed - sideMs };
}

const topOf = (target: TargetRange | null) =>
  target?.max !== undefined && target.max > target.min ? target.max : undefined;

const secondsUp = (ms: number) => Math.ceil(ms / 1000);

export function holdState(hold: Hold, run: HoldRun, now: Date): HoldState {
  const { side, ms } = sideAt(hold, elapsedMs(run, now));
  const heldMs = ms - hold.leadInSeconds * 1000;
  const state = { side, secondsLeft: 0, secondsHeld: Math.max(0, Math.floor(heldMs / 1000)), atTop: false };
  if (heldMs < 0) return { ...state, phase: "lead-in", secondsLeft: secondsUp(-heldMs) };
  const bottomMs = (hold.target?.min ?? 0) * 1000;
  if (heldMs < bottomMs) return { ...state, phase: "hold", secondsLeft: secondsUp(bottomMs - heldMs) };
  if (hold.ends === "at-target") return { ...state, phase: "done", secondsHeld: hold.target.min };
  const top = topOf(hold.target);
  return { ...state, phase: "over", atTop: top !== undefined && heldMs >= top * 1000 };
}

// Every cue of the hold, with how long into it it's due
function allCues({ leadInSeconds, ...hold }: Hold): (HoldCue & { atMs: number })[] {
  const cue = (name: HoldCue["cue"], side: 1 | 2, seconds: number) => ({ cue: name, side, atMs: seconds * 1000 });
  if (hold.ends === "on-stop") {
    const top = topOf(hold.target);
    const side = hold.firstSideSeconds === undefined ? 1 : 2;
    return [
      cue("start", side, leadInSeconds),
      ...(hold.target ? [cue("bottom", side, leadInSeconds + hold.target.min)] : []),
      ...(top === undefined ? [] : [cue("top", side, leadInSeconds + top)]),
    ];
  }
  const { min } = hold.target;
  return ([1, 2] as const).slice(0, hold.sides).flatMap((side) => {
    const start = leadInSeconds * side + min * (side - 1);
    const last = LAST_SECONDS.filter((left) => left < min).map((left) => cue("last-seconds", side, start + min - left));
    return [cue("start", side, start), ...last, cue("end", side, start + min)];
  });
}

// The cues that fall due between one look at the hold and the next
export function holdCues(hold: Hold, run: HoldRun, before: Date, now: Date): HoldCue[] {
  const [from, to] = [elapsedMs(run, before), elapsedMs(run, now)];
  return allCues(hold)
    .filter(({ atMs }) => atMs > from && atMs <= to && to - atMs < LATE_CUE_MS)
    .map(({ cue, side }) => ({ cue, side }));
}

// What Stop fills in: the seconds held, to the nearest whole one
export function finishedHoldSeconds(hold: Hold, run: HoldRun, now: Date): number {
  const { ms } = sideAt(hold, elapsedMs(run, now));
  return Math.max(0, Math.round(ms / 1000 - hold.leadInSeconds));
}

// Whether Stop goes on to side 2 rather than filling in the seconds: side 1 of a one-sided hold until Stop (#237)
export const stopsToNextSide = (hold: Hold) =>
  hold.ends === "on-stop" && hold.sides === 2 && hold.firstSideSeconds === undefined;

// What Stop does to a hold until Stop: on side 1 of 2 it goes on to side 2, which counts down from side 1's seconds,
// then up (none when side 1 held nothing); otherwise it fills in the seconds held. For both sides that's the lower, as a
// one-sided Set's value is per side, so a fading side 2 doesn't move the target up
export function stoppedHold(hold: Hold, run: HoldRun, now: Date): { nextSide: Hold } | { seconds: number } {
  const seconds = finishedHoldSeconds(hold, run, now);
  if (hold.ends !== "on-stop" || hold.sides === 1) return { seconds };
  if (!stopsToNextSide(hold)) return { seconds: Math.min(seconds, hold.firstSideSeconds ?? seconds) };
  return { nextSide: { ...hold, target: seconds > 0 ? { min: seconds } : null, firstSideSeconds: seconds } };
}

// The hold a Set of this Workout Exercise is timed as, or null when it isn't timed or is a Recovery Exercise's. A carry
// is timed too, at its fixed seconds (#236). A one-sided Exercise is timed on both sides, as its Set covers both
// (#237), but a test in an Assessment is one hold and has no target. A deload week's target is one number
export function strengthHold(
  { slug, loadType, planned }: Pick<InProgressWorkoutExercise, "slug" | "loadType" | "planned">,
  { assessment, deloadWeek }: Pick<InProgressWorkout, "assessment" | "deloadWeek">,
): Hold | null {
  const exercise = exerciseBySlug(slug);
  if ((loadType !== "timed" && loadType !== "carried") || !exercise || exercise.recovery) return null;
  const aim = planned?.target;
  const range =
    assessment || (aim?.unit !== "seconds" && aim?.unit !== "carry")
      ? null
      : ((deloadWeek ? null : targetRange(exercise, aim)) ?? { min: aim.seconds });
  const sides = exercise.unilateral && !assessment ? 2 : 1;
  return { leadInSeconds: HOLD_LEAD_IN_SECONDS, sides, ends: "on-stop", target: range };
}
