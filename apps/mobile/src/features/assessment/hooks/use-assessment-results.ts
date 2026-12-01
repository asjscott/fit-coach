import { LatestAssessment } from "@fit/shared";
import { useCallback, useState } from "react";
import { ApiError, useApi } from "@/api";
import { useReloadOnVisit } from "@/features/workouts/hooks/use-reload-on-visit";
import { errorMessage } from "@/utils/error-message";
import { assessmentResultsPath, type ResultsOf } from "../results-path";

// An Assessment's results, the newest unless one is named (#218): undefined until they arrive (or when they can't),
// null when there's no such Assessment, or none yet. The phone keeps no copy. Reloads on every visit, and when a
// Pending Workout uploads, since that may be the one that completes an Assessment
export function useAssessmentResults({ id, workoutId }: ResultsOf = {}) {
  const api = useApi();
  const [results, setResults] = useState<LatestAssessment | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setResults(LatestAssessment.parse(await api(assessmentResultsPath({ id, workoutId }))));
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setResults(null);
        setError(null);
      } else setError(errorMessage(err));
    }
  }, [api, id, workoutId]);

  useReloadOnVisit(refresh);

  return { results, error, refresh };
}
