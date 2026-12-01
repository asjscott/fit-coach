import { Workout } from "@fit/shared";
import { useEffect, useState } from "react";
import { ApiError, useApi } from "@/api";
import { errorMessage } from "@/utils/error-message";

type Loaded = { id: string; workout: Workout | null; error: string | null };

// One uploaded Workout from the server by id, for one History hasn't loaded, such as an old one a Progress point links
// to (#219). Asks only while `needed`. workout is null when it isn't the user's or no longer exists, error when it
// couldn't be asked; both undefined while loading or not needed
export function useWorkout(id: string, needed: boolean) {
  const api = useApi();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!needed) return;
    let live = true;
    api(`/workouts/${encodeURIComponent(id)}`).then(
      (found) => live && setLoaded({ id, workout: Workout.parse(found), error: null }),
      (err) =>
        live &&
        setLoaded(
          err instanceof ApiError && err.status === 404
            ? { id, workout: null, error: null }
            : { id, workout: null, error: errorMessage(err) },
        ),
    );
    return () => {
      live = false;
    };
  }, [api, id, needed]);

  const current = needed && loaded?.id === id ? loaded : null;
  return { workout: current?.workout ?? undefined, error: current?.error ?? undefined, isLoading: needed && !current };
}
