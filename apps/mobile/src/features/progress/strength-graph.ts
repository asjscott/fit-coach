import { localDateOf } from "@fit/engines";
import { fromKg, type PrMeasure, type StrengthExercise, type StrengthGraph, type WeightUnit } from "@fit/shared";
import { dayMonthLabel, describeSet, weekDatesLabel } from "../workouts/format";
import { exerciseName, setReading } from "../workouts/library";
import { type ChartRange, lineChart } from "./chart";

// The Exercise the graph opens on (spec #214 story 50): the one chosen last while it's listed, else the most recently
// done, the list's first. null with none listed
export function pickedExercise(exercises: readonly StrengthExercise[], chosen: string | null): string | null {
  if (chosen && exercises.some(({ slug }) => slug === chosen)) return chosen;
  return exercises[0]?.slug ?? null;
}

function measureLabel(measure: PrMeasure, unit: WeightUnit, jump: boolean) {
  if (measure === "e1rm") return `Best estimated max from each Workout, ${unit}`;
  if (measure === "load") return `Heaviest load for 8 reps from each Workout, ${unit}`;
  if (measure === "reps") return `Most ${jump ? "contacts" : "reps"} in a Set from each Workout`;
  return "Longest Set in seconds from each Workout";
}

// Why there's no point when the Exercise has Sets: none of them counts by its PR rule
function noPointsLabel(measure: PrMeasure) {
  if (measure === "e1rm") return "Points show for Sets of 12 reps or fewer, as they do for PRs.";
  if (measure === "load") return "Points show for Sets of 8 reps or more, as they do for PRs.";
  return "No Sets to show yet.";
}

// The strength graph for one Exercise (spec #214 stories 42 to 62): each Workout's best Set a point, and the Working
// Level a stepped line, both in the user's unit when they're kg. Each point's detail is its Set and date, with the
// Workout to open. A line at each Block start, each deload week shaded (its detail "Deload" and its dates) and a marker
// on the day of each Assessment that tested the Exercise, by the Assessment's id, whose results it opens
export function strengthGraphView(
  graph: StrengthGraph,
  {
    exercise,
    unit,
    range,
    today,
    timeZone,
    locale,
  }: {
    exercise: StrengthExercise | undefined;
    unit: WeightUnit;
    range: ChartRange;
    today: string;
    timeZone: string;
    // The phone's language when undefined
    locale?: string;
  },
) {
  const inKg = graph.measure === "e1rm" || graph.measure === "load";
  const shown = (value: number) => (inKg ? fromKg(value, unit) : value);
  const localDate = (iso: string) => localDateOf(new Date(iso), timeZone);
  const reading = setReading(graph.slug);

  const chart = lineChart({
    points: graph.points.map(({ workoutId, date, value }) => ({
      id: workoutId,
      date: localDate(date),
      value: shown(value),
    })),
    steps: graph.workingLevel.map(({ date, value }) => ({
      date: localDate(date),
      value: value === null ? null : shown(value),
    })),
    lines: graph.blockStarts.map((monday) => ({ id: `block-${monday}`, date: monday })),
    bands: graph.deloadWeeks.map(({ from, to }) => ({ id: `deload-${from}`, from, to })),
    markers: graph.assessments.map(({ id, date }) => ({ id, date: localDate(date) })),
    // Reps and seconds are whole (#245)
    wholeValues: !inKg,
    range,
    today,
  });
  // The year shows on a deload week that isn't this year's
  const now = new Date(`${today}T12:00:00`);
  const deloads = Object.fromEntries(
    graph.deloadWeeks.map(({ from }) => [
      `deload-${from}`,
      { label: "Deload", dates: weekDatesLabel(new Date(`${from}T00:00:00`), now, locale) },
    ]),
  );
  const assessments = Object.fromEntries(
    graph.assessments.map(({ id, date }) => [
      id,
      { label: `Assessment on ${dayMonthLabel(`${localDate(date)}T12:00:00`, locale)}, open its results` },
    ]),
  );
  const details = Object.fromEntries(
    graph.points.map(({ workoutId, date, set }) => [
      workoutId,
      { label: `${describeSet(set, unit, reading)} · ${dayMonthLabel(date, locale)}`, workoutId },
    ]),
  );
  const movedUpFrom = exercise?.movedUpFrom;

  return {
    chart,
    details,
    deloads,
    assessments,
    measureLabel: measureLabel(graph.measure, unit, reading.jump),
    // The value axis's numbers: whole kg or lb, as estimates are rough
    valueLabel: (value: number) => value.toLocaleString(locale, { maximumFractionDigits: inKg ? 0 : 1 }),
    movedUpFrom: movedUpFrom
      ? `Moved up from ${exerciseName(movedUpFrom.slug)} on ${dayMonthLabel(movedUpFrom.date, locale)}`
      : null,
    noPoints: graph.points.length ? null : noPointsLabel(graph.measure),
  };
}
