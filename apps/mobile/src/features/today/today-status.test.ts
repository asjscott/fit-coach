import { describe, expect, it, vi } from "vitest";
import {
  mobilityHoldLine,
  mobilityTotalLine,
  asksActivityLevel,
  lastWorkoutHeadline,
  restDayLine,
  streakBadge,
  checkInLighterRow,
  showsCheckIn,
  supersetWithLabel,
  todayCard,
  todayLoggedLine,
  todayPlan,
  todayPlanLine,
  todayRestDay,
  todayState,
} from "./today-status";

vi.mock("expo-localization", () => ({ getCalendars: () => [{}] }));

describe("todayState", () => {
  it("is loading until History arrives", () => {
    expect(todayState({ historyLoaded: false, failed: false, workoutCount: 0 })).toBe("loading");
  });

  it("is offline when History couldn't load", () => {
    expect(todayState({ historyLoaded: false, failed: true, workoutCount: 1 })).toBe("offline");
  });

  it("is a first run when there are no Workouts at all", () => {
    expect(todayState({ historyLoaded: true, failed: false, workoutCount: 0 })).toBe("first-run");
  });

  it("is loaded once History arrives with Workouts, Pending ones included", () => {
    expect(todayState({ historyLoaded: true, failed: false, workoutCount: 1 })).toBe("loaded");
  });
});

describe("todayPlan", () => {
  const settled = { isLoaded: true, workoutInProgress: false, hasPlan: true, stale: false };

  it("shows a plan the phone has no reason to doubt", () => {
    expect(todayPlan(settled)).toBe("planned");
  });

  it("asks for a connection in place of a stale plan", () => {
    expect(todayPlan({ ...settled, stale: true })).toBe("connect");
  });

  it("doesn't ask for a connection while an upload or the next plan is on its way", () => {
    expect(todayPlan({ ...settled, stale: true, syncing: true })).toBe("planning");
  });

  it("shows a plan that isn't stale whatever is syncing", () => {
    expect(todayPlan({ ...settled, syncing: true })).toBe("planned");
  });

  it("offers nothing during a Workout, stale or not", () => {
    expect(todayPlan({ ...settled, workoutInProgress: true })).toBe("none");
    expect(todayPlan({ ...settled, workoutInProgress: true, stale: true })).toBe("none");
  });

  it("offers nothing until the Logbook has loaded, or without a plan", () => {
    expect(todayPlan({ ...settled, isLoaded: false })).toBe("none");
    expect(todayPlan({ ...settled, hasPlan: false })).toBe("none");
  });
});

describe("todayRestDay", () => {
  const now = new Date(2026, 10, 4, 18);
  const finishedOffline = [
    {
      startedAt: new Date(2026, 10, 4, 7).toISOString(),
      endedAt: new Date(2026, 10, 4, 8).toISOString(),
      workoutExercises: [],
    },
  ];

  it("recommends a Rest Day after a Workout finished offline, above the line asking for a connection", () => {
    expect(todayRestDay("connect", finishedOffline, now, 4)).toBe("trained-today");
  });

  it("recommends a Rest Day above the Planned Workout", () => {
    expect(todayRestDay("planned", finishedOffline, now, 4)).toBe("trained-today");
  });

  it("stays quiet with nothing on offer to sit above", () => {
    expect(todayRestDay("none", finishedOffline, now, 4)).toBeNull();
  });

  it("recommends a Rest Day after a hard Activity yesterday, logged offline", () => {
    const run = {
      minutes: 45,
      effort: "hard" as const,
      date: "2026-11-03",
      endedAt: new Date(2026, 10, 3, 18).toISOString(),
    };
    expect(todayRestDay("connect", [], now, 3, [run])).toBe("hard-activity-yesterday");
  });
});

describe("restDayLine", () => {
  // Wednesday 4 November 2026; yesterday's Activities end on Tuesday
  const now = new Date(2026, 10, 4, 18);
  const yesterday = (fields: object) => ({
    type: "run" as const,
    minutes: 45,
    effort: "hard" as const,
    date: "2026-11-03",
    endedAt: new Date(2026, 10, 3, 18).toISOString(),
    ...fields,
  });

  it("names yesterday's hard Activity", () => {
    expect(restDayLine("hard-activity-yesterday", [yesterday({})], now)).toBe(
      "Yesterday's run was hard (45 min), and this week's Workouts still fit. You can still train if you want to.",
    );
  });

  it("calls a long Activity at an easier Effort long, and a sport by its name", () => {
    const football = yesterday({ type: "sport", name: "football", minutes: 95, effort: "moderate" });
    expect(restDayLine("hard-activity-yesterday", [football], now)).toBe(
      "Yesterday's football was long (95 min), and this week's Workouts still fit. You can still train if you want to.",
    );
  });

  it("says why for the Workouts' reasons as before", () => {
    expect(restDayLine("trained-yesterday", [], now)).toBe(
      "You trained yesterday, and this week's Workouts still fit. You can still train if you want to.",
    );
  });
});

describe("todayCard", () => {
  const ready = {
    isLoaded: true,
    state: "loaded",
    plan: "planned",
    workoutInProgress: false,
    assessmentFirst: false,
    finishedToday: false,
    restDay: null,
    dayFinished: false,
  } as const;

  it("offers the plan on an ordinary day", () => {
    expect(todayCard(ready)).toBe("ready");
  });

  it("waits for the phone and History, so a finished day doesn't flash as ready", () => {
    expect(todayCard({ ...ready, isLoaded: false })).toBe("loading");
    expect(todayCard({ ...ready, state: "loading" })).toBe("loading");
  });

  it("puts a Workout under way first", () => {
    expect(todayCard({ ...ready, workoutInProgress: true, finishedToday: true })).toBe("resume");
  });

  it("is done for today once a Workout is finished, whatever else a Rest Day says", () => {
    expect(todayCard({ ...ready, finishedToday: true, restDay: "days-per-week-reached" })).toBe("done");
  });

  it("is done for today with no plan to offer next", () => {
    expect(todayCard({ ...ready, plan: "connect", finishedToday: true })).toBe("done");
  });

  it("leads with the Assessment when the user hasn't one", () => {
    expect(todayCard({ ...ready, plan: "none", assessmentFirst: true })).toBe("assessment");
  });

  it("recommends rest without a Workout finished today", () => {
    expect(todayCard({ ...ready, restDay: "trained-yesterday" })).toBe("rest");
  });

  it("stands in for a stale plan", () => {
    expect(todayCard({ ...ready, plan: "connect" })).toBe("connect");
    expect(todayCard({ ...ready, plan: "planning" })).toBe("connect");
  });

  it("offers a Manual Workout with nothing else to show", () => {
    expect(todayCard({ ...ready, plan: "none" })).toBe("manual");
  });

  it("gives way to the Day Summary on a finished day, after training or on a Rest Day kept", () => {
    expect(todayCard({ ...ready, finishedToday: true, dayFinished: true })).toBe("day-summary");
    expect(todayCard({ ...ready, restDay: "trained-yesterday", dayFinished: true })).toBe("day-summary");
  });

  it("still puts a Workout under way first on a finished day", () => {
    expect(todayCard({ ...ready, workoutInProgress: true, dayFinished: true })).toBe("resume");
  });
});

describe("todayLoggedLine", () => {
  const workout = (startedAt: string, endedAt: string, kg: number) => ({
    startedAt,
    endedAt,
    workoutExercises: [
      { slug: "goblet-squat", sets: [{ kind: "external" as const, kg, reps: 10, loggedAt: startedAt }] },
    ],
  });

  it("sums the day's Workouts", () => {
    const morning = workout("2026-10-21T08:00:00Z", "2026-10-21T08:30:00Z", 20);
    const evening = workout("2026-10-21T18:00:00Z", "2026-10-21T18:14:00Z", 10);
    expect(todayLoggedLine([morning, evening], "kg")).toBe("2 Sets · 44 min · 300 kg");
  });

  // User story 18: Volume shows in the user's unit
  it("gives Volume in the user's unit", () => {
    const morning = workout("2026-10-21T08:00:00Z", "2026-10-21T08:30:00Z", 20);
    expect(todayLoggedLine([morning], "lb")).toBe("1 Set · 30 min · 441 lb");
  });

  it("leaves out Volume with none, as on a bodyweight day", () => {
    const pushUps = {
      startedAt: "2026-10-21T08:00:00Z",
      endedAt: "2026-10-21T08:10:00Z",
      workoutExercises: [
        { slug: "push-up", sets: [{ kind: "bodyweight" as const, reps: 10, loggedAt: "2026-10-21T08:05:00Z" }] },
      ],
    };
    expect(todayLoggedLine([pushUps], "kg")).toBe("1 Set · 10 min");
  });
});

describe("todayPlanLine", () => {
  it("counts the Exercises and Sets, with the time", () => {
    const plannedExercises = [{ sets: 3 }, { sets: 4 }];
    expect(todayPlanLine(plannedExercises, 2640)).toBe("2 Exercises · 7 Sets · About 44 min");
  });

  it("uses the singular for one", () => {
    expect(todayPlanLine([{ sets: 1 }], 600)).toBe("1 Exercise · 1 Set · About 10 min");
  });

  it("says when the check-in took Sets off", () => {
    expect(todayPlanLine([{ sets: 3 }], 900, true)).toBe(
      "1 Exercise · 3 Sets · About 15 min · lighter after your check-in",
    );
  });
});

describe("showsCheckIn", () => {
  const base = { card: "ready", hasDaysWorkout: true, checkIn: "not-checked-in" } as const;

  it("shows with a Planned Workout to start, ready or on a Rest Day", () => {
    expect(showsCheckIn(base)).toBe(true);
    expect(showsCheckIn({ ...base, card: "rest" })).toBe(true);
  });

  it("goes once the user has checked in", () => {
    expect(showsCheckIn({ ...base, checkIn: "checked-in" })).toBe(false);
  });

  it("goes once a Workout starts or is done that day", () => {
    expect(showsCheckIn({ ...base, card: "resume" })).toBe(false);
    expect(showsCheckIn({ ...base, card: "done" })).toBe(false);
  });

  it("doesn't show without a Planned Workout to start", () => {
    expect(showsCheckIn({ ...base, card: "rest", hasDaysWorkout: false })).toBe(false);
    for (const card of ["loading", "assessment", "connect", "manual"] as const) {
      expect(showsCheckIn({ ...base, card })).toBe(false);
    }
  });

  it("waits until the phone has read today's check-in", () => {
    expect(showsCheckIn({ ...base, checkIn: "unread" })).toBe(false);
  });
});

describe("checkInLighterRow", () => {
  const full = { lighter: false, fullWorkout: false };

  it("leaves no row, and no gap, while the check-in leaves the Workout full (#147)", () => {
    expect(checkInLighterRow(full)).toEqual({ shown: false, note: false, chip: false });
  });

  it("shows the note and Full workout once the check-in makes the Workout lighter", () => {
    expect(checkInLighterRow({ ...full, lighter: true })).toEqual({ shown: true, note: true, chip: true });
  });

  it("keeps Full workout, without the note, while it's chosen, so it can be turned off again", () => {
    expect(checkInLighterRow({ ...full, fullWorkout: true })).toEqual({ shown: true, note: false, chip: true });
  });
});

describe("supersetWithLabel", () => {
  it("names the partner exactly as the library does", () => {
    expect(supersetWithLabel("Barbell Romanian deadlift")).toBe("Superset with Barbell Romanian deadlift");
    expect(supersetWithLabel("Prone Y-T-W raise")).toBe("Superset with Prone Y-T-W raise");
  });
});

// Spec #158 story 4: an existing user with no Activity Level is asked once
describe("asksActivityLevel", () => {
  it("asks a user who has no Activity Level and hasn't skipped the question", () => {
    expect(asksActivityLevel({ activityLevel: undefined, skipped: false })).toBe(true);
  });

  it("never asks again once the user has answered or skipped", () => {
    expect(asksActivityLevel({ activityLevel: "active", skipped: false })).toBe(false);
    expect(asksActivityLevel({ activityLevel: undefined, skipped: true })).toBe(false);
  });

  it("waits until the phone knows whether the question was skipped", () => {
    expect(asksActivityLevel({ activityLevel: undefined, skipped: undefined })).toBe(false);
  });
});

describe("a Mobility Workout's list", () => {
  const hold = (slug: string, sets: number, seconds: number) => ({
    slug,
    sets,
    target: { unit: "seconds" as const, seconds },
  });

  it("gives each hold's time, its sides and changes included", () => {
    expect(mobilityHoldLine(hold("pigeon", 1, 45), "45 s per side")).toBe("1 min 50 s · 45 s per side");
    expect(mobilityHoldLine(hold("cat-cow", 1, 45), "45 s")).toBe("55 s · 45 s");
    expect(mobilityHoldLine(hold("foam-roll-quads", 2, 50), "50 s")).toBe("2 min · 2 Sets · 50 s");
  });

  it("gives the total", () => {
    expect(mobilityTotalLine([hold("pigeon", 1, 45), hold("cat-cow", 1, 45)])).toBe("2 holds · About 3 min");
    expect(mobilityTotalLine([hold("pigeon", 1, 45)])).toBe("1 hold · About 2 min");
  });
});

describe("lastWorkoutHeadline", () => {
  // Wednesday 25 November 2026, 7 pm on the phone
  const now = new Date(2026, 10, 25, 19);
  const at = (day: number, hour: number) => new Date(2026, 10, day, hour).toISOString();
  const sets = (count: number, kind: "external" | "timed", loggedAt: string) =>
    Array.from({ length: count }, () =>
      kind === "external" ? { kind, kg: 20, reps: 8, loggedAt } : { kind, seconds: 45, loggedAt },
    );
  const workout = (day: number, exercises: [slug: string, count: number, kind?: "external" | "timed"][]) => ({
    startedAt: at(day, 9),
    endedAt: at(day, 10),
    workoutExercises: exercises.map(([slug, count, kind = "external"]) => ({
      slug,
      sets: sets(count, kind, at(day, 9)),
    })),
  });

  it("names a Workout by its three most-credited Muscles, as the Day Summary does, and says when", () => {
    const fullBody = workout(24, [
      ["dumbbell-bench-press", 3],
      ["goblet-squat", 4],
      ["one-arm-dumbbell-row", 3],
    ]);
    expect(lastWorkoutHeadline(fullBody, now)).toBe("Last workout · Quads, glutes and chest · Yesterday");
  });

  it("names a Recovery Workout by its kind", () => {
    const mobility = workout(25, [
      ["cat-cow", 2, "timed"],
      ["open-book", 2, "timed"],
    ]);
    expect(lastWorkoutHeadline(mobility, now)).toBe("Last workout · Mobility · Today");
  });

  it("gives the weekday within the week, and calls a Workout with no known Exercise a Workout", () => {
    expect(lastWorkoutHeadline(workout(22, [["not-in-the-library", 2]]), now)).toBe("Last workout · Workout · Sunday");
  });
});

describe("streakBadge", () => {
  it("shows the Weekly Streak beside today's date from 1 week", () => {
    expect(streakBadge(1)).toBe("🔥 1");
    expect(streakBadge(3)).toBe("🔥 3");
  });

  it("is hidden at 0, and when the streak can't be worked out", () => {
    expect(streakBadge(0)).toBeNull();
    expect(streakBadge(null)).toBeNull();
  });
});
