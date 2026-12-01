import { useCallback, useMemo, useState } from "react";
import type { z } from "zod";
import { ApiError, useApi } from "@/api";
import { useReloadOnVisit } from "@/features/workouts/hooks/use-reload-on-visit";
import { errorMessage } from "@/utils/error-message";
import { progressCache } from "../stored-progress";

// One Progress chart's data from the server, kept on the phone so the chart shows offline as it last loaded (spec #214
// stories 8 and 9). Starts from the phone's copy, named `name` (see progress-cache.ts), then reloads on every visit
// and keeps each answer. Undefined until either arrives. `schema` must be stable, such as a module's constant; a new
// name or path starts again from that one's copy. A null path loads nothing, for a chart with nothing to show yet
export function useProgressData<T>(name: string, path: string | null, schema: z.ZodType<T>) {
  const api = useApi();
  const copy = useMemo(() => progressCache.copy(name, schema), [name, schema]);
  // Tagged with the name it's for, so another chart's data never shows for a moment after a change
  const [loaded, setLoaded] = useState<{ name: string; data: T } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The API couldn't be reached at all, as opposed to answering with an error
  const [isOffline, setIsOffline] = useState(false);

  const refresh = useCallback(async () => {
    if (path === null) return;
    // The copy first, unless the server has already answered for this name
    copy.read().then(
      (stored) => {
        if (stored !== null) setLoaded((now) => (now?.name === name ? now : { name, data: stored }));
      },
      () => {},
    );
    try {
      const data = schema.parse(await api(path));
      setLoaded({ name, data });
      setError(null);
      setIsOffline(false);
      copy.keep(data).catch(() => {});
    } catch (err) {
      setError(errorMessage(err));
      setIsOffline(!(err instanceof ApiError));
    }
  }, [api, copy, name, path, schema]);

  useReloadOnVisit(refresh);

  const data = loaded?.name === name ? loaded.data : undefined;
  return { data, error, isOffline, refresh };
}
