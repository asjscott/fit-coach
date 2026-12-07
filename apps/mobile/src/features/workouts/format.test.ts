import { toKg, type Set } from "@fit/shared";
import { weekStart } from "@fit/engines";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  describeSet,
  durationLabel,
  elapsedClockLabel,
  elapsedLabel,
  previousSetsLabel,
  prLabel,
  prsHeadline,
  setParts,
  setsSummary,
  timeLabel,
  estimatedTimeLabel,
  loadLabel,
  timeStat,
  volumeLabel,
  weightLabel,
  weekDatesLabel,
  weekdayLabel,
  noAlternativeLabel,
  plannedSetsLabel,
  recoveryWorkoutLabel,
  setTargetLabel,
  upNextLabel,
  straightToLabel,
  supersetLetter,
  restChoiceLabel,
  secondsLabel,
  supersetNote,
  workoutExerciseSummary,
  workoutTimesLabel,
  workoutWhenLabel,
} from "./format";
import { setReading, targetReading, type SetReading } from "./library";

// How a one-sided Exercise's Sets read, a Jump's and the walk's
const oneSided: SetReading = { unilateral: true, jump: false, inMinutes: false, eachHand: false };
const jump: SetReading = { unilateral: false, jump: true, inMinutes: false, eachHand: false };
const walk: SetReading = { unilateral: false, jump: false, inMinutes: true, eachHand: false };

const phone = vi.hoisted(() => ({ uses24hourClock: false as boolean | null }));
vi.mock("expo-localization", () => ({ getCalendars: () => [phone] }));

beforeEach(() => {
  phone.uses24hourClock = false;
});

const minutes = (n: number) => n * 60_000;

describe("elapsedLabel", () => {
  it("counts the whole minutes since the Workout started", () => {
    expect(elapsedLabel(minutes(12) + 59_000)).toBe("12 min");
  });

  it("reads as hours and minutes after an hour, like the Time Stat", () => {
    expect(elapsedLabel(minutes(65))).toBe("1 h 5 min");
    expect(elapsedLabel(minutes(120) + 30_000)).toBe("2 h");
  });

  it("reads 0 min when the phone's clock is behind the start", () => {
    expect(elapsedLabel(-minutes(2))).toBe("0 min");
  });
});

// A moment on a local date, so these read the same in any time zone
const at = (day: number, hours: number, minutes: number) => new Date(2026, 10, day, hours, minutes).toISOString();
const now = new Date(2026, 10, 4, 12, 0);

describe("timeLabel", () => {
  it("follows the phone's 12-hour clock", () => {
    expect(timeLabel(at(4, 19, 53))).toMatch(/^7:53\sPM$/i);
  });

  it("follows the phone's 24-hour clock", () => {
    phone.uses24hourClock = true;
    expect(timeLabel(at(4, 19, 53))).toBe("19:53");
    expect(timeLabel(at(4, 0, 5))).toMatch(/^0?0:05$/);
  });

  it("leaves it to the locale when the browser doesn't say", () => {
    phone.uses24hourClock = null;
    expect(timeLabel(at(4, 19, 53))).toMatch(/7:53|19:53/);
  });
});

describe("workoutWhenLabel", () => {
  it("says the date once when the Workout starts and ends on it", () => {
    expect(workoutWhenLabel({ startedAt: at(4, 7, 1), endedAt: at(4, 7, 7) }, now)).toMatch(
      /^Today, 7:01\sAM – 7:07\sAM$/i,
    );
  });

  it("gives both dates when the Workout runs past midnight", () => {
    expect(workoutWhenLabel({ startedAt: at(3, 23, 30), endedAt: at(4, 0, 15) }, now)).toMatch(
      /^Yesterday, 11:30\sPM – Today, 12:15\sAM$/i,
    );
  });

  it("gives both dates when the start was moved to an earlier date", () => {
    const label = workoutWhenLabel({ startedAt: new Date(2026, 9, 20, 7, 1).toISOString(), endedAt: at(4, 7, 7) }, now);
    expect(label).toMatch(/(20 Oct|Oct 20), 7:01\sAM – Today, 7:07\sAM$/i);
  });
});

describe("workoutTimesLabel", () => {
  it("is just the times on one date", () => {
    expect(workoutTimesLabel({ startedAt: at(4, 7, 1), endedAt: at(4, 7, 7) }, now)).toMatch(/^7:01\sAM – 7:07\sAM$/i);
  });

  it("gives both dates when they differ", () => {
    expect(workoutTimesLabel({ startedAt: at(3, 23, 30), endedAt: at(4, 0, 15) }, now)).toMatch(
      /^Yesterday, 11:30\sPM – Today, 12:15\sAM$/i,
    );
  });
});

describe("durationLabel", () => {
  it("gives a finished Workout's length to the nearest minute", () => {
    const startedAt = "2026-10-25T09:00:00.000Z";
    expect(durationLabel({ startedAt, endedAt: "2026-10-25T09:48:30.000Z" })).toBe("49 min");
    expect(durationLabel({ startedAt, endedAt: "2026-10-25T11:05:00.000Z" })).toBe("2 h 5 min");
  });

  it("gives a span of days in hours and minutes, never as a clock", () => {
    const startedAt = "2026-10-23T09:00:00.000Z";
    expect(durationLabel({ startedAt, endedAt: "2026-10-25T10:00:00.000Z" })).toBe("49 h");
    expect(durationLabel({ startedAt, endedAt: "2026-10-25T10:07:00.000Z" })).toBe("49 h 7 min");
  });
});

describe("recoveryWorkoutLabel", () => {
  const label = (...slugs: string[]) =>
    recoveryWorkoutLabel({
      startedAt: "2026-11-24T09:00:00.000Z",
      endedAt: "2026-11-24T09:20:20.000Z",
      workoutExercises: slugs.map((slug) => ({
        slug,
        loadType: "timed" as const,
        sets: [{ kind: "timed" as const, seconds: 45, loggedAt: "2026-11-24T09:10:00.000Z" }],
      })),
    });

  it("names the Mobility Workout by the time it took, and the one with the walk", () => {
    expect(label("pigeon", "cat-cow")).toBe("Mobility · 20 min");
    expect(label("walk", "cat-cow")).toBe("Walk and mobility");
  });

  it("names no other Workout", () => {
    expect(label("plank", "cat-cow")).toBeNull();
  });
});

describe("elapsedClockLabel", () => {
  it("reads as minutes and seconds, then hours", () => {
    expect(elapsedClockLabel(0)).toBe("0:00");
    expect(elapsedClockLabel(65_000)).toBe("1:05");
    expect(elapsedClockLabel((48 * 60 + 12) * 1000 + 999)).toBe("48:12");
    expect(elapsedClockLabel((3600 + 5 * 60 + 9) * 1000)).toBe("1:05:09");
  });

  it("shows a start in the future (a clock change) as zero", () => {
    expect(elapsedClockLabel(-5000)).toBe("0:00");
  });
});

const loggedAt = "2026-10-24T09:05:00.000Z";
const lifted = (kg: number, reps: number): Set => ({ kind: "external", kg, reps, loggedAt });

describe("setsSummary", () => {
  it("says the weight once when every Set used it", () => {
    expect(setsSummary([lifted(18, 10), lifted(18, 10), lifted(18, 8)], "kg")).toBe("18 kg × 10, 10, 8");
  });

  it("gives each Set its weight when the weight changed", () => {
    expect(setsSummary([lifted(16, 10), lifted(18.5, 8)], "kg")).toBe("16 kg × 10, 18.5 kg × 8");
  });

  it("lists reps or seconds with the unit once", () => {
    const reps = (n: number): Set => ({ kind: "bodyweight", reps: n, loggedAt });
    const hold = (seconds: number): Set => ({ kind: "timed", seconds, loggedAt });
    expect(setsSummary([reps(12), reps(10)], "kg")).toBe("12, 10 reps");
    expect(setsSummary([hold(45)], "kg")).toBe("45 s");
  });

  // #177: in seconds whatever the length, minutes only for the walk
  it("lists long holds in seconds", () => {
    const hold = (seconds: number): Set => ({ kind: "timed", seconds, loggedAt });
    expect(setsSummary([hold(90), hold(75)], "kg")).toBe("90, 75 s");
    expect(previousSetsLabel([hold(90), hold(60)], "kg")).toBe("Last: 90, 60 s");
  });

  it("gives the walk's Sets in minutes, each in full when it has seconds over (#109)", () => {
    const walked = (seconds: number): Set => ({ kind: "timed", seconds, loggedAt });
    expect(setsSummary([walked(1200)], "kg", walk)).toBe("20 min");
    expect(setsSummary([walked(90), walked(75)], "kg", walk)).toBe("1 min 30 s, 1 min 15 s");
    expect(previousSetsLabel([walked(1200)], "kg", walk)).toBe("Last: 20 min");
  });

  // #236
  it("says a carry's load once, then its seconds, in each hand when it takes two", () => {
    const carried = (kg: number, seconds: number): Set => ({ kind: "carried", kg, seconds, loggedAt });
    expect(setsSummary([carried(20, 40), carried(20, 35)], "kg")).toBe("20 kg × 40, 35 s");
    expect(setsSummary([carried(20, 40), carried(24, 30)], "kg")).toBe("20 kg × 40 s, 24 kg × 30 s");
    expect(setsSummary([carried(20, 40)], "kg", setReading("farmers-carry"))).toBe("20 kg each hand × 40 s");
  });

  it("is empty with no Sets", () => {
    expect(setsSummary([], "kg")).toBe("");
  });
});

describe("workoutExerciseSummary", () => {
  it("counts the Sets before summarising them", () => {
    expect(workoutExerciseSummary([lifted(18, 10), lifted(18, 8)], "kg")).toBe("2 Sets · 18 kg × 10, 8");
    expect(workoutExerciseSummary([lifted(18, 10)], "kg")).toBe("1 Set · 18 kg × 10");
  });

  it("says when nothing is logged yet", () => {
    expect(workoutExerciseSummary([], "kg")).toBe("Not started");
  });

  it("shows the Previous Sets until something is logged", () => {
    const previous = [lifted(18, 10), lifted(18, 10), lifted(18, 8)];
    expect(workoutExerciseSummary([], "kg", previous)).toBe("Last: 18 kg × 10, 10, 8");
    expect(workoutExerciseSummary([lifted(20, 6)], "kg", previous)).toBe("1 Set · 20 kg × 6");
  });
});

describe("workoutExerciseSummary in a Workout started from a plan", () => {
  const planned = { sets: 3, target: { unit: "kg", kg: 20, reps: 8 } } as const;

  it("shows the target Sets until something is logged, ahead of the Previous Sets", () => {
    expect(workoutExerciseSummary([], "kg", [lifted(18, 10)], planned)).toBe("3 Sets · 20 kg × 8");
    expect(workoutExerciseSummary([lifted(20, 6)], "kg", [lifted(18, 10)], planned)).toBe("1 Set · 20 kg × 6");
  });

  it("says the target is per side for a one-sided Exercise, as Today does", () => {
    expect(workoutExerciseSummary([], "kg", undefined, planned, oneSided)).toBe("3 Sets · 20 kg × 8 per side");
  });
});

// #141: a Jump's reps are its contacts wherever its Sets show, as the plan's sheet already says
describe("a Jump's Sets", () => {
  const jumps = { sets: 3, target: { unit: "reps", reps: 6 } } as const;

  it("counts an upcoming Jump's target Sets in contacts", () => {
    expect(workoutExerciseSummary([], "kg", undefined, jumps, jump)).toBe("3 Sets · 6 contacts");
  });

  it("reads a logged Jump Set in contacts, and its row's big number with contacts after it", () => {
    const landed: Set = { kind: "bodyweight", reps: 10, loggedAt };
    expect(describeSet(landed, "kg", jump)).toBe("10 contacts");
    expect(setParts(landed, "kg", jump)).toEqual([[10, "contacts"]]);
  });

  it("summarises logged and Previous Jump Sets in contacts", () => {
    const landed = (contacts: number): Set => ({ kind: "bodyweight", reps: contacts, loggedAt });
    expect(setsSummary([landed(6), landed(6)], "kg", jump)).toBe("6, 6 contacts");
    expect(workoutExerciseSummary([landed(6)], "kg", undefined, jumps, jump)).toBe("1 Set · 6 contacts");
    expect(workoutExerciseSummary([], "kg", [landed(5)], undefined, jump)).toBe("Last: 5 contacts");
  });

  it("still says reps for a bodyweight Exercise that isn't a Jump", () => {
    const reps: Set = { kind: "bodyweight", reps: 12, loggedAt };
    expect(describeSet(reps, "kg")).toBe("12 reps");
    expect(workoutExerciseSummary([], "kg", undefined, { sets: 3, target: { unit: "reps", reps: 12 } })).toBe(
      "3 Sets · 12 reps",
    );
  });
});

describe("setTargetLabel", () => {
  it.each([
    ["a load", { unit: "kg", kg: 22.5, reps: 8 }, "22.5 kg × 8"],
    ["reps", { unit: "reps", reps: 12 }, "12 reps"],
    ["seconds", { unit: "seconds", seconds: 40 }, "40 s"],
    ["a band level", { unit: "band", level: "medium", reps: 12 }, "Medium band × 12"],
    ["a two-word band level", { unit: "band", level: "extra_heavy", reps: 12 }, "Extra heavy band × 12"],
  ] as const)("reads %s the way a Set does", (_name, target, label) => {
    expect(setTargetLabel(target, "kg")).toBe(label);
  });

  it("reads a timed target in seconds at every length (#177)", () => {
    expect(setTargetLabel({ unit: "seconds", seconds: 60 }, "kg")).toBe("60 s");
    expect(setTargetLabel({ unit: "seconds", seconds: 90 }, "kg")).toBe("90 s");
    expect(plannedSetsLabel({ sets: 3, target: { unit: "seconds", seconds: 90 } }, "kg", oneSided)).toBe(
      "3 Sets · 90 s per side",
    );
  });

  it("reads the walk's target in minutes", () => {
    expect(setTargetLabel({ unit: "seconds", seconds: 1200 }, "kg", walk)).toBe("20 min");
    expect(plannedSetsLabel({ sets: 1, target: { unit: "seconds", seconds: 1200 } }, "kg", walk)).toBe(
      "1 Set · 20 min",
    );
  });

  it("names a load as it's sized, with no floating-point noise of a profile's summed loads", () => {
    expect(setTargetLabel({ unit: "kg", kg: 6.25, reps: 8 }, "kg")).toBe("6.25 kg × 8");
    expect(setTargetLabel({ unit: "kg", kg: 2.5 + 0.1 + 0.2, reps: 8 }, "kg")).toBe("2.8 kg × 8");
  });
});

// Stories 62–66 (#183)
describe("setTargetLabel with its Exercise's range", () => {
  it.each([
    ["a weighted target", "goblet-squat", { unit: "kg", kg: 20, reps: 9 }, "20 kg × 8–12 · aim for 9"],
    ["one past the range", "goblet-squat", { unit: "kg", kg: 20, reps: 14 }, "20 kg × 8–20 · aim for 14"],
    ["one short of the range", "goblet-squat", { unit: "kg", kg: 20, reps: 6 }, "20 kg × 6–12 · aim for 6"],
    ["a band target", "band-row", { unit: "band", level: "medium", reps: 12 }, "Medium band × 10–15 · aim for 12"],
    ["a bodyweight target", "push-up", { unit: "reps", reps: 10 }, "10–15 reps"],
    ["a bodyweight target at the top", "push-up", { unit: "reps", reps: 15 }, "15+ reps"],
    ["a timed target", "plank", { unit: "seconds", seconds: 40 }, "40–60 s"],
    ["a timed target at the top", "plank", { unit: "seconds", seconds: 60 }, "60+ s"],
    [
      "a one-sided target",
      "one-arm-dumbbell-row",
      { unit: "kg", kg: 20, reps: 9 },
      "20 kg × 8–12 per side · aim for 9",
    ],
    ["a one-sided timed target", "side-plank", { unit: "seconds", seconds: 40 }, "40–60 s per side"],
    ["a Ballistic Exercise", "kettlebell-swing", { unit: "kg", kg: 16, reps: 8 }, "16 kg × 8"],
    ["a Jump", "box-jump", { unit: "reps", reps: 5 }, "5 contacts"],
    // #236: a carry is its load for a time, the load in each hand when it takes two
    ["a two-handed carry", "farmers-carry", { unit: "carry", kg: 20, seconds: 40 }, "20 kg each hand × 40 s"],
    ["a one-sided carry", "suitcase-carry", { unit: "carry", kg: 20, seconds: 40 }, "20 kg × 40 s per side"],
    ["a one-weight carry", "overhead-carry", { unit: "carry", kg: 12, seconds: 40 }, "12 kg × 40 s"],
    ["a carry planned before #236", "farmers-carry", { unit: "kg", kg: 20, reps: 8 }, "20 kg each hand × 8"],
    ["a Recovery Exercise", "cat-cow", { unit: "seconds", seconds: 45 }, "45 s"],
    ["an Exercise this app version doesn't know", "not-in-library", { unit: "reps", reps: 10 }, "10 reps"],
  ] as const)("reads %s", (_name, slug, target, label) => {
    expect(setTargetLabel(target, "kg", targetReading(slug, undefined))).toBe(label);
  });

  it("reads a load in pounds", () => {
    const target = { unit: "kg", kg: 9.0718474, reps: 9 } as const;
    expect(setTargetLabel(target, "lb", targetReading("goblet-squat", false))).toBe("20 lb × 8–12 · aim for 9");
  });

  it("reads one number in the deload week", () => {
    const reading = targetReading("one-arm-dumbbell-row", true);
    expect(setTargetLabel({ unit: "kg", kg: 12, reps: 8 }, "kg", reading)).toBe("12 kg × 8 per side");
    expect(setTargetLabel({ unit: "seconds", seconds: 40 }, "kg", targetReading("plank", true))).toBe("40 s");
  });

  it("is what Today and the logging screen's rows show after the Sets", () => {
    const planned = { sets: 3, target: { unit: "kg", kg: 20, reps: 9 } } as const;
    const reading = targetReading("goblet-squat", undefined);
    expect(plannedSetsLabel(planned, "kg", reading)).toBe("3 Sets · 20 kg × 8–12 · aim for 9");
    expect(workoutExerciseSummary([], "kg", undefined, planned, reading)).toBe("3 Sets · 20 kg × 8–12 · aim for 9");
  });
});

describe("noAlternativeLabel", () => {
  it("names the equipment and the Exercise that dropped out", () => {
    expect(noAlternativeLabel("bodyweight_only", "Lat pulldown")).toBe("No Bodyweight only option for lat pulldown");
    expect(noAlternativeLabel("full_gym", "Chin-up")).toBe("No Full gym option for chin-up");
  });
});

describe("plannedSetsLabel", () => {
  const planned = { sets: 3, target: { unit: "kg", kg: 20, reps: 8 } } as const;

  it("counts the Sets before the target", () => {
    expect(plannedSetsLabel(planned, "kg")).toBe("3 Sets · 20 kg × 8");
    expect(plannedSetsLabel({ ...planned, sets: 1 }, "kg")).toBe("1 Set · 20 kg × 8");
  });

  it("says the target is per side for a one-sided Exercise", () => {
    expect(plannedSetsLabel(planned, "kg", oneSided)).toBe("3 Sets · 20 kg × 8 per side");
  });

  // Story 13 (#105): a jump's dose is contacts, with no load
  it("counts a jump's target in contacts", () => {
    expect(plannedSetsLabel({ sets: 3, target: { unit: "reps", reps: 10 } }, "kg", jump)).toBe("3 Sets · 10 contacts");
  });
});

describe("previousSetsLabel", () => {
  it("reads like the Sets summary, after Last", () => {
    expect(previousSetsLabel([lifted(18, 10), lifted(18, 10), lifted(18, 8)], "kg")).toBe("Last: 18 kg × 10, 10, 8");
  });
});

describe("estimatedTimeLabel", () => {
  it("gives the time to the nearest minute", () => {
    expect(estimatedTimeLabel(2640)).toBe("About 44 min");
    expect(estimatedTimeLabel(1725)).toBe("About 29 min");
  });

  it("stays in minutes over an hour, to match the Workout Length", () => {
    expect(estimatedTimeLabel(3600)).toBe("About 60 min");
    expect(estimatedTimeLabel(4500)).toBe("About 75 min");
  });
});

describe("timeStat", () => {
  it("gives under an hour in minutes", () => {
    expect(timeStat(48.5 * 60_000)).toEqual({ value: "49", unit: "min" });
  });

  it("gives an hour or more as hours and minutes, the minutes as the unit", () => {
    expect(timeStat(125 * 60_000)).toEqual({ value: "2 h 5", unit: "min" });
  });

  it("gives whole hours in hours alone", () => {
    expect(timeStat(49 * 60 * 60_000)).toEqual({ value: "49", unit: "h" });
  });
});

describe("weekDatesLabel", () => {
  // The range's dash always sits between thin spaces, whatever spacing the engine's Intl data uses
  const range = "\u2009–\u2009";
  const now = new Date(2026, 10, 3);

  it("gives a week inside one month as its days and month", () => {
    expect(weekDatesLabel(new Date(2026, 9, 12), now, "en-GB")).toBe(`12${range}18 Oct`);
  });

  it("names both months when the week crosses into the next", () => {
    expect(weekDatesLabel(new Date(2026, 9, 26), now, "en-GB")).toBe(`26 Oct${range}1 Nov`);
  });

  it("orders the day and month as the user's locale does", () => {
    expect(weekDatesLabel(new Date(2026, 9, 12), now, "en-US")).toBe(`Oct 12${range}18`);
    expect(weekDatesLabel(new Date(2026, 9, 26), now, "en-US")).toBe(`Oct 26${range}Nov 1`);
  });

  it("adds the year to a week from another year", () => {
    expect(weekDatesLabel(new Date(2025, 11, 29), now, "en-GB")).toBe(`29 Dec 2025${range}4 Jan 2026`);
  });

  // The week of Monday 26 Oct 2026 ends on Sunday 1 Nov, the day North America's clocks go back (#150)
  // With Monday's offset from UTC, in minutes, so each test can check the zone took hold: process.env.TZ changes the
  // zone only where tests run in a child process, as Vitest's default forks pool does
  describe.each([
    ["America/Vancouver", 7 * 60],
    ["America/Edmonton", 6 * 60],
  ])("across the clock change in %s", (timeZone, mondayOffsetMinutes) => {
    const savedTimeZone = process.env.TZ;
    beforeEach(() => {
      process.env.TZ = timeZone;
    });
    const formatRange = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, "formatRange");
    afterEach(() => {
      // Assigning undefined would store the string "undefined", which reads as UTC for every later test
      if (savedTimeZone === undefined) delete process.env.TZ;
      else process.env.TZ = savedTimeZone;
      if (formatRange) Object.defineProperty(Intl.DateTimeFormat.prototype, "formatRange", formatRange);
    });
    // As History has it: the Monday of a Workout logged on the Sunday evening, after the change
    const historyWeekStart = () => {
      expect(new Date(2026, 9, 26).getTimezoneOffset()).toBe(mondayOffsetMinutes);
      return weekStart(new Date("2026-11-02T02:30:00.000Z"));
    };

    it("labels the week Monday to Sunday", () => {
      expect(weekDatesLabel(historyWeekStart(), now, "en-GB")).toBe(`26 Oct${range}1 Nov`);
      expect(weekDatesLabel(historyWeekStart(), now, "en-US")).toBe(`Oct 26${range}Nov 1`);
    });

    it("labels the week Monday to Sunday on an engine without formatRange, as iOS's", () => {
      Reflect.deleteProperty(Intl.DateTimeFormat.prototype, "formatRange");
      expect(new Intl.DateTimeFormat().formatRange).toBeUndefined();
      expect(weekDatesLabel(historyWeekStart(), now, "en-GB")).toBe(`26 Oct${range}1 Nov`);
      expect(weekDatesLabel(historyWeekStart(), now, "en-US")).toBe(`Oct 26${range}Nov 1`);
    });

    // iOS's Hermes formats every date with the offset in force now, standard time, an hour west of Monday's (#156)
    it("labels the week Monday to Sunday on an engine that formats with the offset in force now, as iOS's", () => {
      const NativeDateTimeFormat = Intl.DateTimeFormat;
      const standardTime = `Etc/GMT+${mondayOffsetMinutes / 60 + 1}`;
      function wrongOffsetFormat(locale?: string | string[], options?: Intl.DateTimeFormatOptions) {
        return new NativeDateTimeFormat(locale, { timeZone: standardTime, ...options });
      }
      vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: wrongOffsetFormat });
      try {
        expect(new Intl.DateTimeFormat("en-GB", { day: "numeric" }).format(historyWeekStart())).toBe("25");
        expect(weekDatesLabel(historyWeekStart(), now, "en-GB")).toBe(`26 Oct${range}1 Nov`);
        expect(weekDatesLabel(historyWeekStart(), now, "en-US")).toBe(`Oct 26${range}Nov 1`);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });
});

describe("weekdayLabel", () => {
  const savedTimeZone = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = "America/Vancouver";
  });
  afterEach(() => {
    if (savedTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = savedTimeZone;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // Sunday 1 Nov 2026 at local midnight, in daylight time, before the clocks go back that morning
  const sundayBeforeTheChange = () => {
    const day = new Date(2026, 10, 1);
    expect(day.getTimezoneOffset()).toBe(7 * 60);
    return day;
  };

  it("names the day of the week", () => {
    expect(weekdayLabel(sundayBeforeTheChange())).toBe("Sunday");
  });

  // iOS's Hermes formats every date with the offset in force now, standard time, an hour west of Sunday's (#156)
  it("names the day of the week on an engine that formats with the offset in force now, as iOS's", () => {
    const NativeDateTimeFormat = Intl.DateTimeFormat;
    function wrongOffsetFormat(locale?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return new NativeDateTimeFormat(locale, { timeZone: "Etc/GMT+8", ...options });
    }
    vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: wrongOffsetFormat });
    vi.spyOn(Date.prototype, "toLocaleDateString").mockImplementation(function (this: Date, locale, options) {
      return wrongOffsetFormat(locale, options).format(this);
    });
    expect(new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(sundayBeforeTheChange())).toBe("Saturday");
    expect(sundayBeforeTheChange().toLocaleDateString("en-GB", { weekday: "long" })).toBe("Saturday");
    expect(weekdayLabel(sundayBeforeTheChange())).toBe("Sunday");
  });
});

describe("describeSet", () => {
  it("reads a Set as its Load Type records it", () => {
    expect(describeSet(lifted(16, 10), "kg")).toBe("16 kg × 10");
    expect(describeSet({ kind: "bodyweight", reps: 12, loggedAt }, "kg")).toBe("12 reps");
    expect(describeSet({ kind: "timed", seconds: 45, loggedAt }, "kg")).toBe("45 s");
    expect(describeSet({ kind: "carried", kg: 20, seconds: 40, loggedAt }, "kg")).toBe("20 kg × 40 s");
  });

  it("reads a timed Set in seconds at every length, and the walk's in minutes (#177)", () => {
    expect(describeSet({ kind: "timed", seconds: 90, loggedAt }, "kg")).toBe("90 s");
    expect(describeSet({ kind: "timed", seconds: 1200, loggedAt }, "kg", walk)).toBe("20 min");
    expect(describeSet({ kind: "timed", seconds: 90, loggedAt }, "kg", walk)).toBe("1 min 30 s");
  });
});

// #177: the Exercise decides, not the length
describe("setReading", () => {
  it("reads only the one-Set walk in minutes", () => {
    expect(setReading("walk").inMinutes).toBe(true);
    expect(setReading("plank").inMinutes).toBe(false);
    expect(setReading("not-in-the-library").inMinutes).toBe(false);
  });
});

describe("setParts", () => {
  it("splits a Set into numbers and the units after them", () => {
    expect(setParts(lifted(16, 10), "kg")).toEqual([
      [16, "kg ×"],
      [10, ""],
    ]);
    expect(setParts({ kind: "timed", seconds: 45, loggedAt }, "kg")).toEqual([[45, "s"]]);
  });
});

describe("supersetLetter", () => {
  it("names the Workout's supersets A, B, C in order", () => {
    expect([0, 1, 2].map(supersetLetter)).toEqual(["A", "B", "C"]);
  });
});

describe("straightToLabel", () => {
  it("names the other Exercise exactly as the library does", () => {
    expect(straightToLabel("Barbell Romanian deadlift")).toBe("No rest: straight to Barbell Romanian deadlift");
  });
});

describe("secondsLabel", () => {
  it.each([
    [55, "55 s"],
    [110, "1 min 50 s"],
    [120, "2 min"],
  ] as const)("reads %i s as %s", (seconds, label) => {
    expect(secondsLabel(seconds)).toBe(label);
  });
});

describe("restChoiceLabel", () => {
  it.each([
    ["auto", "Auto"],
    [30, "30 s"],
    [60, "1 min"],
    [75, "1 min 15 s"],
    [180, "3 min"],
  ] as const)("reads %s as %s", (choice, label) => {
    expect(restChoiceLabel(choice)).toBe(label);
  });
});

describe("supersetNote", () => {
  // A chin-up (120 s Sets, 90 s rest) with a lateral raise (60 s Sets, 45 s rest)
  const member = (slug: string, logged: number, planned: number) => ({
    slug,
    sets: Array<Set>(logged).fill({ kind: "bodyweight", reps: 8, loggedAt: "2026-11-09T10:00:00Z" }),
    planned: { sets: planned, target: { unit: "reps" as const, reps: 8 } },
  });
  const note = (chinUp: [number, number], raise: [number, number]) =>
    supersetNote([member("chin-up", ...chinUp), member("dumbbell-lateral-raise", ...raise)]);

  it("gives the longer of the two rests after each round", () => {
    expect(note([0, 3], [0, 3])).toBe("No rest between them, then 90 s rest");
  });

  it("gives the chosen rest", () => {
    expect(supersetNote([member("chin-up", 0, 1), member("dumbbell-lateral-raise", 0, 3)], 60)).toBe(
      "No rest between them, then 60 s rest",
    );
    expect(supersetNote([member("chin-up", 1, 1), member("dumbbell-lateral-raise", 1, 3)], 60)).toBe(
      "Chin-up is done: 60 s rest between Sets",
    );
  });

  it("says when the one with more Sets will rest its own time", () => {
    expect(note([0, 1], [0, 3])).toBe("No rest between them, then 90 s rest. Once Chin-up is done, 45 s");
  });

  it("keeps the pair's rest until the round both are in is over", () => {
    expect(note([1, 1], [0, 3])).toBe("No rest between them, then 90 s rest. Once Chin-up is done, 45 s");
  });

  it("gives the one left its own rest once the other is done", () => {
    expect(note([1, 1], [1, 3])).toBe("Chin-up is done: 45 s rest between Sets");
    expect(note([1, 1], [2, 3])).toBe("Chin-up is done: 45 s rest between Sets");
    expect(note([1, 1], [3, 3])).toBe("Chin-up is done: 45 s rest between Sets");
  });
});

// User stories 18 and 19: every load shows in the user's unit, and 25 lb entered always shows as 25 lb
describe("loads in the user's unit", () => {
  const pounds = (lb: number, reps: number) => lifted(toKg(lb, "lb"), reps);
  const planned = { sets: 3, target: { unit: "kg", kg: 20, reps: 8 } } as const;

  it("shows a load entered in pounds as entered, never 24.9", () => {
    expect(loadLabel(toKg(25, "lb"), "lb")).toBe("25 lb");
    expect(describeSet(pounds(25, 10), "lb")).toBe("25 lb × 10");
    expect(setParts(pounds(45, 5), "lb")).toEqual([
      [45, "lb ×"],
      [5, ""],
    ]);
  });

  it("shows a load sized in the user's unit as it is, and rounds one in the other to 0.5", () => {
    expect(loadLabel(20, "lb")).toBe("44 lb");
    expect(loadLabel(16.25, "kg")).toBe("16.25 kg");
  });

  it("says the weight once in a Sets summary and Previous Sets when every Set used it", () => {
    expect(setsSummary([pounds(25, 10), pounds(25, 10), pounds(25, 8)], "lb")).toBe("25 lb × 10, 10, 8");
    expect(previousSetsLabel([pounds(25, 10), pounds(30, 8)], "lb")).toBe("Last: 25 lb × 10, 30 lb × 8");
  });

  it("shows a Planned Workout's target in the user's unit", () => {
    expect(setTargetLabel(planned.target, "lb")).toBe("44 lb × 8");
    expect(plannedSetsLabel(planned, "lb")).toBe("3 Sets · 44 lb × 8");
    expect(workoutExerciseSummary([], "lb", undefined, planned)).toBe("3 Sets · 44 lb × 8");
  });

  it("leaves reps, seconds and band levels as they are", () => {
    expect(describeSet({ kind: "bodyweight", reps: 12, loggedAt }, "lb")).toBe("12 reps");
    expect(setTargetLabel({ unit: "band", level: "medium", reps: 12 }, "lb")).toBe("Medium band × 12");
  });

  it("gives Volume in whole units of the user's choice, with thousands separators", () => {
    expect(volumeLabel(1000, "lb")).toBe("2,205");
    expect(volumeLabel(1000, "kg")).toBe("1,000");
  });

  it("gives an estimate such as an Estimated maximum to the tenth of the user's unit", () => {
    expect(weightLabel(16.8, "kg")).toBe("16.8 kg");
    expect(weightLabel(16.8, "lb")).toBe("37 lb");
    expect(weightLabel(20, "lb")).toBe("44.1 lb");
  });
});

// PRs found at upload (#130): what each kind of best reads as, and the line that celebrates them
describe("prLabel", () => {
  it("gives a weighted Exercise's estimated one-rep maximum and the one it beat to the same whole unit", () => {
    expect(prLabel({ slug: "goblet-squat", measure: "e1rm", best: 21.33, previous: 18.67 }, "kg")).toBe(
      "Estimated max 21 kg, up from 19 kg",
    );
    // 162.0 lb against 154.3 lb once read "162 lb, up from 154.3 lb" (#146)
    expect(prLabel({ slug: "barbell-bench-press", measure: "e1rm", best: 73.5, previous: 70 }, "lb")).toBe(
      "Estimated max 162 lb, up from 154 lb",
    );
  });

  it("gives both estimated maximums to the tenth when whole units would read the same", () => {
    expect(prLabel({ slug: "goblet-squat", measure: "e1rm", best: 21.33, previous: 21.1 }, "kg")).toBe(
      "Estimated max 21.3 kg, up from 21.1 kg",
    );
    expect(prLabel({ slug: "goblet-squat", measure: "e1rm", best: 21.02, previous: 20.6 }, "kg")).toBe(
      "Estimated max 21.0 kg, up from 20.6 kg",
    );
  });

  it("gives a weighted Ballistic Exercise's load for 8 reps", () => {
    expect(prLabel({ slug: "kettlebell-swing", measure: "load", best: 20, previous: 16 }, "kg")).toBe(
      "20 kg for 8 reps, up from 16 kg",
    );
  });

  it("gives a weight in the user's unit (#126)", () => {
    expect(prLabel({ slug: "goblet-squat", measure: "e1rm", best: 20, previous: 16.8 }, "lb")).toBe(
      "Estimated max 44 lb, up from 37 lb",
    );
    expect(prLabel({ slug: "kettlebell-swing", measure: "load", best: 12.5, previous: 11.34 }, "lb")).toBe(
      "27.5 lb for 8 reps, up from 25 lb",
    );
  });

  it("gives the most reps or seconds in a Set", () => {
    expect(prLabel({ slug: "push-up", measure: "reps", best: 14, previous: 12 }, "kg")).toBe("14 reps, up from 12");
    expect(prLabel({ slug: "plank", measure: "seconds", best: 50, previous: 45 }, "kg")).toBe("50 s, up from 45 s");
  });
});

describe("prsHeadline", () => {
  it("names the Exercise of a single PR", () => {
    expect(prsHeadline([{ slug: "goblet-squat", measure: "e1rm", best: 21, previous: 18 }])).toBe(
      "New PR: Goblet squat",
    );
  });

  it("counts several and names each", () => {
    expect(
      prsHeadline([
        { slug: "goblet-squat", measure: "e1rm", best: 21, previous: 18 },
        { slug: "plank", measure: "seconds", best: 50, previous: 45 },
      ]),
    ).toBe("2 new PRs: Goblet squat, Plank");
  });
});

describe("upNextLabel", () => {
  it("says which Set comes next and its target", () => {
    const reading = targetReading("goblet-squat", undefined);
    expect(upNextLabel({ setNumber: 2, plannedSets: 3 }, { unit: "kg", kg: 20, reps: 9 }, "kg", reading)).toBe(
      "Set 2 of 3 · 20 kg × 8–12 · aim for 9",
    );
  });

  it("is only the Set with no plan", () => {
    expect(upNextLabel({ setNumber: 3 }, undefined, "kg")).toBe("Set 3");
  });
});
