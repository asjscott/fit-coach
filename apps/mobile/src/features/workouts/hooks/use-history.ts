import { mondayOf, weeklyStreakSince, weeklyVolumeStart, type WeeklyStreakInput } from "@fit/engines";
import { Activity, Workout, type ActivityChange } from "@fit/shared";
import { useCallback, useRef, useState } from "react";
import { useApi } from "@/api";
import { useCurrentUser, useTimeZone } from "@/features/user/current-user-provider";
import { errorMessage } from "@/utils/error-message";

const PAGE_SIZE = 20;

// The moment History's Activities are loaded back to: the oldest Workout loaded while more Workouts remain, so an
// Activity shows among the Workouts around it; null for all of them once every Workout is loaded
const activitiesCutoff = (workouts: Workout[], workoutsHaveMore: boolean) =>
  workoutsHaveMore ? (workouts.at(-1)?.startedAt ?? null) : null;

// Whether these Activities, newest first, reach back past the cutoff
const reaches = (activities: Activity[], cutoff: string | null) => {
  const oldest = activities.at(-1);
  return cutoff !== null && oldest !== undefined && Date.parse(oldest.endedAt) < Date.parse(cutoff);
};

// The user's uploaded Workouts and Activities (#247) from the server, newest first, a page at a time.
// Nothing is stored on the phone (ADR 0001). Use it through HistoryProvider, so the
// History and Workout detail screens share one list
export function useHistoryState() {
  const api = useApi();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const activitiesHaveMore = useRef(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // Ignores a page that arrives after a newer refresh started
  const generation = useRef(0);
  const loadingMore = useRef(false);
  // What the Weekly Streak needs besides the Workouts, read when a refresh pages back so refresh stays stable
  const streak = useRef<Omit<WeeklyStreakInput, "workouts" | "now"> | null>(null);
  const { user } = useCurrentUser();
  const timeZone = useTimeZone();
  const daysPerWeek = user?.profile.daysPerWeek;
  streak.current =
    user?.onboardedAt && daysPerWeek !== undefined ? { daysPerWeek, onboardedAt: user.onboardedAt, timeZone } : null;

  // The page after the given Workout, or the newest page
  const fetchPage = useCallback(
    async (after?: Workout) => {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (after) {
        query.set("before", after.startedAt);
        query.set("beforeId", after.id);
      }
      const page = Workout.array().parse(await api(`/workouts?${query}`));
      return { page, hasMore: page.length === PAGE_SIZE };
    },
    [api],
  );

  // The page of Activities after the given one, or the newest page
  const fetchActivityPage = useCallback(
    async (after?: Activity) => {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (after) {
        query.set("before", after.endedAt);
        query.set("beforeId", after.id);
      }
      const page = Activity.array().parse(await api(`/activities?${query}`));
      return { page, hasMore: page.length === PAGE_SIZE };
    },
    [api],
  );

  // Pages on from these Activities until they reach back past the cutoff, or there are no more
  const activitiesTo = useCallback(
    async (loaded: Activity[], more: boolean, cutoff: string | null) => {
      while (more && !reaches(loaded, cutoff)) {
        const result = await fetchActivityPage(loaded.at(-1));
        loaded = [...loaded, ...result.page];
        more = result.hasMore;
      }
      return { loaded, more };
    },
    [fetchActivityPage],
  );

  // Loads the newest pages again, so a just-uploaded Workout shows at the top. Pages back until the
  // weekly Volume's 8 weeks and the Weekly Streak's weeks are covered, so those weeks' totals are whole
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const now = new Date();
    const since = weeklyVolumeStart(now).getTime();
    // The oldest Workout loaded is before the week the streak stops at, so that week is whole too. That week depends on
    // the Workouts loaded so far, so it's worked out again after each page
    const streakOf = streak.current && { ...streak.current, now };
    const streakCovered = (workouts: Workout[], oldest: Workout) =>
      !streakOf ||
      mondayOf(new Date(oldest.startedAt), streakOf.timeZone) < weeklyStreakSince({ ...streakOf, workouts });
    try {
      let loaded: Workout[] = [];
      let more = true;
      let oldest: Workout | undefined;
      while (more && (!oldest || Date.parse(oldest.startedAt) >= since || !streakCovered(loaded, oldest))) {
        const result = await fetchPage(oldest);
        if (current !== generation.current) return;
        loaded = [...loaded, ...result.page];
        more = result.hasMore;
        oldest = loaded.at(-1);
      }
      const newActivities = await activitiesTo([], true, activitiesCutoff(loaded, more));
      if (current !== generation.current) return;
      activitiesHaveMore.current = newActivities.more;
      setActivities(newActivities.loaded);
      setWorkouts(loaded);
      setHasMore(more);
      setError(null);
    } catch (err) {
      // Offline: drop what was shown, so History holds only the Pending Workouts
      if (current !== generation.current) return;
      setWorkouts(null);
      setError(errorMessage(err));
    }
  }, [fetchPage, activitiesTo]);

  const loadMore = useCallback(async () => {
    if (!workouts?.length || !hasMore || loadingMore.current) return;
    const current = generation.current;
    loadingMore.current = true;
    setIsLoadingMore(true);
    try {
      const result = await fetchPage(workouts[workouts.length - 1]);
      const loaded = [...workouts, ...result.page];
      const more = await activitiesTo(activities, activitiesHaveMore.current, activitiesCutoff(loaded, result.hasMore));
      if (current !== generation.current) return;
      activitiesHaveMore.current = more.more;
      setActivities(more.loaded);
      setWorkouts(loaded);
      setHasMore(result.hasMore);
    } catch (err) {
      if (current === generation.current) setError(errorMessage(err));
    } finally {
      loadingMore.current = false;
      setIsLoadingMore(false);
    }
  }, [fetchPage, activitiesTo, activities, hasMore, workouts]);

  // Deletes an uploaded Workout on the server, then drops it from the list. Throws when
  // the request fails (for example, offline), leaving the Workout in place
  const deleteWorkout = useCallback(
    async (id: string) => {
      await api(`/workouts/${encodeURIComponent(id)}`, { method: "DELETE" });
      setWorkouts((current) => current?.filter((workout) => workout.id !== id) ?? null);
    },
    [api],
  );

  // Edits an uploaded Activity on the server, then shows the edit. Throws when the request fails (for example,
  // offline), leaving it as it was
  const changeActivity = useCallback(
    async (id: string, change: ActivityChange) => {
      const changed = Activity.parse(
        await api(`/activities/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(change) }),
      );
      setActivities((current) =>
        current
          .map((activity) => (activity.id === id ? changed : activity))
          .sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt)),
      );
    },
    [api],
  );

  // Deletes an uploaded Activity on the server, then drops it. Throws when the request fails
  const deleteActivity = useCallback(
    async (id: string) => {
      await api(`/activities/${encodeURIComponent(id)}`, { method: "DELETE" });
      setActivities((current) => current.filter((activity) => activity.id !== id));
    },
    [api],
  );

  // Only the Activities as far back as the Workouts loaded, so none shows out of place before the Workouts around it
  const cutoff = workouts && activitiesCutoff(workouts, hasMore);
  const shownActivities = workouts
    ? activities.filter((activity) => !cutoff || Date.parse(activity.endedAt) >= Date.parse(cutoff))
    : [];

  // workouts is null while loading, and after the newest page failed to load (offline); activities is empty then
  return {
    workouts,
    activities: shownActivities,
    error,
    isLoading: !workouts && !error,
    isLoadingMore,
    refresh,
    loadMore,
    deleteWorkout,
    changeActivity,
    deleteActivity,
  };
}
