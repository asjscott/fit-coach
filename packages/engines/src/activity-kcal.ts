import type { Activity, ActivityType, Effort } from "@fit/shared";

// METs by Activity type and Effort, from the 2024 Adult Compendium of Physical Activities (Herrmann et al., 2024,
// pacompendium.com), by code. Sport and other cover too many activities for one code each, so they take middle values
// (spec #246, ADR 0012): sport the median of the Compendium's Sports chapter (6.5) at Moderate, other the middle of
// its moderate-intensity band (3.0 to 5.9 METs, so 4.5), each 1.5 METs either side for Easy and Hard
export const ACTIVITY_METS: Record<ActivityType, Record<Effort, number>> = {
  // 12020 jogging, general, self-selected pace; 12050 running, 6–6.3 mph; 12070 running, 7 mph
  run: { easy: 7.5, moderate: 9.3, hard: 11 },
  // 01015, 01016 and 01017 bicycling, self-selected easy, moderate and vigorous pace
  ride: { easy: 4.3, moderate: 7, hard: 9 },
  // 17081 hiking slowly through fields and hillsides; 17082 hiking at a normal pace; 17035 climbing hills, 6–10%
  // grade, moderate-to-brisk pace
  hike: { easy: 3.8, moderate: 5.3, hard: 7 },
  // 18240 swimming laps, freestyle, slow, recreational; 18290 crawl, medium speed; 18230 laps, freestyle, fast
  swim: { easy: 5.8, moderate: 8, hard: 9.8 },
  sport: { easy: 5, moderate: 6.5, hard: 8 },
  other: { easy: 3, moderate: 4.5, hard: 6 },
};

// An Activity's estimated kcal, net of resting (ADR 0012): (MET − 1) × the body weight × hours, to the kcal. The 1 MET
// of resting is already in the Daily Targets, so it isn't counted again
export function activityKcal(activity: Pick<Activity, "type" | "effort" | "minutes">, weightKg: number): number {
  const met = ACTIVITY_METS[activity.type][activity.effort];
  return Math.round(((met - 1) * weightKg * activity.minutes) / 60);
}
