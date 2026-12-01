import { StrengthExercises, StrengthGraph } from "@fit/shared";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { pickedExercise } from "../strength-graph";
import { progressCache } from "../stored-progress";
import { useProgressData } from "./use-progress-data";

// The Exercise last picked, kept with Progress's copies so sign-out forgets it too
const storedChoice = progressCache.copy("strength.picked", z.string());

// The strength graph's data (spec #214 stories 49 and 50): its Exercises, and the graph of the one picked, which opens
// on the one chosen last on this phone, or the most recently done. Each kept on the phone like any Progress chart
export function useStrengthGraph() {
  const exercises = useProgressData("strength", "/progress/strength", StrengthExercises);
  // Undefined until the phone's choice is read, so the graph doesn't load another Exercise's first
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    storedChoice.read().then(
      (stored) => live && setChosen((now) => (now === undefined ? stored : now)),
      () => live && setChosen((now) => (now === undefined ? null : now)),
    );
    return () => {
      live = false;
    };
  }, []);

  const listed = exercises.data?.exercises;
  const slug = listed && chosen !== undefined ? pickedExercise(listed, chosen) : null;
  const graph = useProgressData(
    `strength.${slug}`,
    slug && `/progress/strength/${encodeURIComponent(slug)}`,
    StrengthGraph,
  );

  const choose = useCallback((picked: string) => {
    setChosen(picked);
    storedChoice.keep(picked).catch(() => {});
  }, []);

  return {
    exercises: listed,
    slug,
    graph: graph.data,
    choose,
    // For the screen's one offline banner
    charts: [exercises, graph],
  };
}

export type StrengthGraphData = ReturnType<typeof useStrengthGraph>;
