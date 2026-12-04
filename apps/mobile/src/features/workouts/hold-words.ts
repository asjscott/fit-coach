import type { HoldState, TargetRange } from "@fit/engines";
import { elapsedClockLabel } from "./format";

// What the guided flow says it's doing: the change before a hold, or sides, and which side is held
export function guidedHeading({ phase, side }: Pick<HoldState, "phase" | "side">, sides: 1 | 2, paused: boolean) {
  if (paused) return "Paused";
  if (phase === "lead-in") return side === 2 ? "Switch sides" : "Change position";
  if (phase === "done") return "Done";
  return sides === 2 ? `Hold, side ${side} of 2` : "Hold";
}

// The flow's clock, with the paused hold's phase left to the heading
export function guidedClock({ secondsLeft }: Pick<HoldState, "secondsLeft">, heading: string) {
  const clock = elapsedClockLabel(secondsLeft * 1000);
  return { clock, label: `${heading}, ${clock} left` };
}

function phaseName({ phase, atTop }: HoldState, target: TargetRange | null): string {
  if (phase === "lead-in") return "Get into position";
  if (phase === "done") return "Done";
  if (phase === "hold" || !target) return "Hold";
  return atTop ? "Top of the range" : "Target reached";
}

// The phase, with the side when it has two; switching to side 2 says so instead (#237)
function sidedPhaseName(state: HoldState, target: TargetRange | null, sides: 1 | 2): string {
  if (sides === 1) return phaseName(state, target);
  if (state.phase === "lead-in" && state.side === 2) return "Switch sides";
  return `${phaseName(state, target)}, side ${state.side} of 2`;
}

// How a running hold reads: its phase, the clock, and both for screen readers
export function holdWords(state: HoldState, target: TargetRange | null, sides: 1 | 2 = 1) {
  const phase = sidedPhaseName(state, target, sides);
  const countsDown = state.phase === "lead-in" || state.phase === "hold";
  const clock = elapsedClockLabel((countsDown ? state.secondsLeft : state.secondsHeld) * 1000);
  return { phase, clock, label: `${phase}, ${clock} ${countsDown ? "left" : "held"}` };
}

// What the warm-up says it's doing (#240): moves rather than holds, so "Go" in place of "Hold"
export function warmUpHeading({ phase, side }: Pick<HoldState, "phase" | "side">, sides: 1 | 2, paused: boolean) {
  if (paused) return "Paused";
  if (phase === "lead-in") return side === 2 ? "Switch sides" : "Get ready";
  if (phase === "done") return "Done";
  return sides === 2 ? `Go, side ${side} of 2` : "Go";
}
