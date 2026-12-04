import { isAvailable, type ProfileWithLoads } from "@fit/engines";
import { Pattern, type Exercise } from "@fit/shared";
import { patternLabels, RECOVERY_LABEL, WARM_UP_LABEL } from "./labels";

export type LibraryRow = {
  exercise: Exercise;
  // The primary equipment profile supports it
  available: boolean;
};

export type LibrarySection = { title: string; data: LibraryRow[] };

// The Exercises tab's list: one group per movement pattern, in Pattern order, each Exercise under
// its first pattern, then the Recovery Exercises and the Warm-up Exercises (#240), which have none. Unless showing all, only what the equipment
// supports is listed
export function librarySections(
  exercises: Exercise[],
  { equipmentProfile, showAll }: { equipmentProfile: ProfileWithLoads; showAll: boolean },
): { sections: LibrarySection[]; availableCount: number; total: number } {
  const rows = exercises.map((exercise) => ({ exercise, available: isAvailable(exercise, equipmentProfile) }));
  const shown = showAll ? rows : rows.filter((row) => row.available);
  const sections = [
    ...Pattern.options.map((pattern) => ({
      title: patternLabels[pattern],
      data: shown.filter((row) => row.exercise.patterns[0]?.pattern === pattern),
    })),
    { title: RECOVERY_LABEL, data: shown.filter((row) => row.exercise.recovery) },
    { title: WARM_UP_LABEL, data: shown.filter((row) => row.exercise.warmUp) },
  ].filter((section) => section.data.length > 0);
  return { sections, availableCount: rows.filter((row) => row.available).length, total: rows.length };
}
