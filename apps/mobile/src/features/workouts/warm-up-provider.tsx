import {
  guidedStep,
  isHoldPaused,
  pauseHold,
  resumeHold,
  startGuidedRun,
  warmUpHold,
  type HoldRun,
  type WarmUpMove,
} from "@fit/engines";
import type { InProgressWorkout } from "@fit/shared";
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Vibration } from "react-native";
import { useLogbook } from "./logbook-provider";
import { playRestBeep, unlockRestSound } from "./rest-sound";
import { offersWarmUp } from "./warm-up-offer";

// When the app opened: a Workout started before it was reopened, and never warms up (#240)
const APP_STARTED_AT = Date.now();
const STEP_MS = 100;

// The warm-up under way: its moves, the one on now, and that move's run
export type CurrentWarmUp = { workoutId: string; moves: readonly WarmUpMove[]; index: number; run: HoldRun };

type WarmUpContextValue = {
  // Whether the Workout opens on the warm-up card
  offersWarmUp: (workout: InProgressWorkout) => boolean;
  warmUp: CurrentWarmUp | null;
  startWarmUp: (workoutId: string, moves: readonly WarmUpMove[]) => void;
  pauseWarmUp: () => void;
  resumeWarmUp: () => void;
  skipWarmUpMove: () => void;
  // Skip on the card, End warm-up, or the last move done: the card goes, for good
  endWarmUp: (workoutId: string) => void;
};

const WarmUpContext = createContext<WarmUpContextValue | null>(null);

function vibrate(end: boolean) {
  try {
    Vibration.vibrate(end ? 600 : 200);
  } catch {
    // It still beeps
  }
}

// The optional follow-along warm-up at the start of a Workout (#240): hands-free, as the guided flow is (#200), with
// 5 s between moves and nothing logged. In memory only, like the rest and the hold, so its time is simply part of the
// Workout's elapsed time, and a Workout reopened after the app closed opens on its first Exercise card
export function WarmUpProvider({ children }: { children: ReactNode }) {
  const { workout, restSoundOn } = useLogbook();
  const [warmUp, setWarmUp] = useState<CurrentWarmUp | null>(null);
  // The Workouts whose warm-up is over: done, skipped or ended
  const [warmedUp, setWarmedUp] = useState<readonly string[]>([]);
  const lookedAt = useRef<Date | null>(null);

  const endWarmUp = useCallback((workoutId: string) => {
    setWarmUp(null);
    setWarmedUp((ids) => (ids.includes(workoutId) ? ids : [...ids, workoutId]));
  }, []);

  // Finished, discarded or signed out: nothing to warm up for
  const workoutId = workout?.id;
  useEffect(() => {
    if (warmUp && warmUp.workoutId !== workoutId) setWarmUp(null);
  }, [warmUp, workoutId]);

  // Looks at the move under way, alerts, and at its end goes on to the next, or ends after the last
  useEffect(() => {
    const move = warmUp?.moves[warmUp.index];
    if (!warmUp || !move || isHoldPaused(warmUp.run)) return;
    const hold = warmUpHold(move);
    const last = lookedAt.current;
    let before = last && Date.now() - last.getTime() < STEP_MS * 5 ? last : new Date();
    const timer = setInterval(() => {
      const now = new Date();
      const step = guidedStep(hold, warmUp.run, before, now);
      before = now;
      lookedAt.current = now;
      if (step.alert) {
        vibrate(step.alert === "long");
        if (restSoundOn) playRestBeep(step.alert === "long");
      }
      if (step.done) {
        clearInterval(timer);
        if (warmUp.index + 1 >= warmUp.moves.length) endWarmUp(warmUp.workoutId);
        else setWarmUp({ ...warmUp, index: warmUp.index + 1, run: startGuidedRun(now) });
      } else if (step.run !== warmUp.run) setWarmUp((latest) => latest && { ...latest, run: step.run });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [warmUp, restSoundOn, endWarmUp]);

  const pauseWarmUp = useCallback(
    () => setWarmUp((current) => current && { ...current, run: pauseHold(current.run, new Date()) }),
    [],
  );

  // Locking the phone or switching apps pauses it where it was
  useEffect(() => {
    const listening = AppState.addEventListener("change", (state) => {
      if (state === "background") pauseWarmUp();
    });
    return () => listening.remove();
  }, [pauseWarmUp]);

  // The sound is unlocked here, as it must come from the tap
  const startWarmUp = useCallback((id: string, moves: readonly WarmUpMove[]) => {
    unlockRestSound();
    if (moves.length) setWarmUp({ workoutId: id, moves, index: 0, run: startGuidedRun(new Date()) });
  }, []);

  const resumeWarmUp = () => {
    unlockRestSound();
    setWarmUp((current) => current && { ...current, run: resumeHold(current.run, new Date()) });
  };

  const skipWarmUpMove = () => {
    unlockRestSound();
    if (!warmUp) return;
    if (warmUp.index + 1 >= warmUp.moves.length) endWarmUp(warmUp.workoutId);
    else setWarmUp({ ...warmUp, index: warmUp.index + 1, run: startGuidedRun(new Date(), isHoldPaused(warmUp.run)) });
  };

  return (
    <WarmUpContext
      value={{
        offersWarmUp: (inProgress) => offersWarmUp(inProgress, APP_STARTED_AT, warmedUp),
        warmUp,
        startWarmUp,
        pauseWarmUp,
        resumeWarmUp,
        skipWarmUpMove,
        endWarmUp,
      }}
    >
      {children}
    </WarmUpContext>
  );
}

export function useWarmUp() {
  const context = use(WarmUpContext);
  if (!context) throw new Error("useWarmUp must be used inside <WarmUpProvider>");
  return context;
}
