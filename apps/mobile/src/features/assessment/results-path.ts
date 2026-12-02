// Which Assessment's results to show (#218): one by its id, as a graph marker names it, or by one of the Workouts it
// came from, as a Workout's detail in History names it; the newest when neither is given
export type ResultsOf = { id?: string; workoutId?: string };

export function assessmentResultsPath({ id, workoutId }: ResultsOf) {
  if (id) return `/assessments/${encodeURIComponent(id)}`;
  if (workoutId) return `/assessments/by-workout/${encodeURIComponent(workoutId)}`;
  return "/assessments/latest";
}
