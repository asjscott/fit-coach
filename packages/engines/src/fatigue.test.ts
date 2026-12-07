import { describe, expect, it } from "vitest";
import { muscleFatigue } from "./fatigue";

const now = new Date("2026-11-04T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

// One Workout of this many Sets of an Exercise, all logged at the same moment
const workout = (id: string, slug: string, sets: number, loggedAt: string) => ({
  id,
  startedAt: loggedAt,
  workoutExercises: [{ slug, sets: Array.from({ length: sets }, () => ({ loggedAt })) }],
});

// Goblet squat: quads and glutes primary, abs secondary
describe("muscleFatigue", () => {
  it("counts 6 Sets from 12 hours ago as 4.5", () => {
    expect(muscleFatigue([workout("w1", "goblet-squat", 6, hoursAgo(12))], now).quads).toBe(4.5);
  });

  it("counts the same 6 Sets from 40 hours ago as 1", () => {
    expect(muscleFatigue([workout("w1", "goblet-squat", 6, hoursAgo(40))], now).quads).toBeCloseTo(1);
  });

  it("counts nothing from 3 days ago", () => {
    expect(muscleFatigue([workout("w1", "goblet-squat", 6, hoursAgo(72))], now)).toEqual({});
  });

  it("counts a secondary Muscle half", () => {
    const fatigue = muscleFatigue([workout("w1", "goblet-squat", 6, hoursAgo(12))], now);

    expect(fatigue.glutes).toBe(4.5);
    expect(fatigue.abs).toBe(2.25);
  });

  it("judges each Set from its own loggedAt", () => {
    const sets = [{ loggedAt: hoursAgo(0) }, { loggedAt: hoursAgo(24) }];
    const mixed = { id: "w1", startedAt: hoursAgo(24), workoutExercises: [{ slug: "goblet-squat", sets }] };

    expect(muscleFatigue([mixed], now).quads).toBe(1.5);
  });

  it("counts a Workout passed twice once", () => {
    const repeated = workout("w1", "goblet-squat", 6, hoursAgo(12));

    expect(muscleFatigue([repeated, repeated], now).quads).toBe(4.5);
  });

  // The walk lists quads and glutes as primary, but a Recovery Exercise isn't training
  it("counts nothing for a Recovery Exercise's Sets", () => {
    const mixed = {
      id: "w1",
      startedAt: hoursAgo(1),
      workoutExercises: [
        { slug: "walk", sets: [{ loggedAt: hoursAgo(1) }] },
        { slug: "goblet-squat", sets: [{ loggedAt: hoursAgo(0) }] },
      ],
    };

    expect(muscleFatigue([workout("w1", "walk", 3, hoursAgo(1))], now)).toEqual({});
    expect(muscleFatigue([mixed], now).quads).toBe(1);
  });

  it("counts nothing for an Exercise this library doesn't know", () => {
    expect(muscleFatigue([workout("w1", "not-in-this-library", 6, hoursAgo(1))], now)).toEqual({});
  });
});

// FA3: the day after a hard Activity Today says to rest all day, so its holds mustn't lapse by the afternoon. In UTC,
// a Hard 45-minute run ending at 6 pm on Tuesday 3 November adds 6.75 to the quads, above FATIGUE_LIMIT's 4 until
// about 1:30 pm on Wednesday
describe("muscleFatigue with the user's timezone", () => {
  const run = { id: "a1", type: "run", minutes: 45, effort: "hard", endedAt: "2026-11-03T18:00:00.000Z" } as const;
  const at = (time: string) => muscleFatigue([], new Date(`2026-11-04T${time}:00.000Z`), [run], "UTC").quads;

  it("reads an Activity from an earlier day as at 8 am, so it's the same all day", () => {
    expect(at("08:00")).toBeCloseTo(6.75 * (1 - 14 / 48));
    expect(at("06:00")).toBe(at("08:00"));
    expect(at("16:00")).toBe(at("08:00"));
    expect(at("23:59")).toBe(at("08:00"));
  });

  it("fades an Activity that ended today from its end, as before", () => {
    const today = { ...run, endedAt: "2026-11-04T07:00:00.000Z" };
    expect(muscleFatigue([], new Date("2026-11-04T19:00:00.000Z"), [today], "UTC").quads).toBeCloseTo(
      6.75 * (1 - 12 / 48),
    );
  });

  it("reads the morning in the user's timezone", () => {
    // 8 am on Wednesday in New York is 1 pm UTC; the run ended at 1 pm there on Tuesday, 19 hours before
    const fatigue = muscleFatigue([], new Date("2026-11-04T22:00:00.000Z"), [run], "America/New_York");
    expect(fatigue.quads).toBeCloseTo(6.75 * (1 - 19 / 48));
  });

  it("reads without a timezone at now", () => {
    expect(muscleFatigue([], new Date("2026-11-04T16:00:00.000Z"), [run]).quads).toBeCloseTo(6.75 * (1 - 22 / 48));
  });
});
