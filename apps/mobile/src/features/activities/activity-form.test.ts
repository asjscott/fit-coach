import type { Activity } from "@fit/shared";
import { describe, expect, it } from "vitest";
import {
  activityAnswers,
  activityKcalLine,
  activityLine,
  draftOf,
  newActivityDraft,
  withDay,
  withEndTime,
} from "./activity-form";

// 8:30 pm on Tuesday 24 November 2026, on the phone's clock, in the phone's timezone, which the server's days follow
const now = new Date(2026, 10, 24, 20, 30);
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ID = "3b241101-e2bb-4255-8caf-4136c566a962";

const localTime = (date: Date) => [date.getDate(), date.getHours(), date.getMinutes()];

describe("the Log activity sheet's form", () => {
  // Spec #246 story 7
  it("starts on today, ending now", () => {
    const draft = newActivityDraft(now, timeZone);

    expect(draft.date).toBe("2026-11-24");
    expect(draft.endedAt).toEqual(now);
  });

  it("ends an earlier day at 6 pm, and today again now", () => {
    const yesterday = withDay(newActivityDraft(now, timeZone), "2026-11-23", now);

    expect(localTime(yesterday.endedAt)).toEqual([23, 18, 0]);
    expect(withDay(yesterday, "2026-11-24", now).endedAt).toEqual(now);
  });

  // Story 8: an end time the user chose stays when they change the day
  it("keeps a chosen end time on another day", () => {
    const morning = withEndTime(newActivityDraft(now, timeZone), new Date(2026, 10, 24, 7, 15));

    expect(localTime(withDay(morning, "2026-11-21", now).endedAt)).toEqual([21, 7, 15]);
  });

  it("gives the Activity to log, ended on its day, logged now", () => {
    const draft = {
      ...withDay(newActivityDraft(now, timeZone), "2026-11-23", now),
      minutes: "45",
      effort: "hard" as const,
    };

    expect(activityAnswers(draft, { id: ID, now })).toEqual({
      activity: {
        id: ID,
        type: "run",
        minutes: 45,
        effort: "hard",
        date: "2026-11-23",
        endedAt: new Date(2026, 10, 23, 18, 0).toISOString(),
        loggedAt: now.toISOString(),
      },
    });
  });

  // Story 3: a sport or other is named; a run is never sent with a name typed before its type changed
  it("names only a sport or other Activity, and asks for its name", () => {
    const draft = { ...newActivityDraft(now, timeZone), minutes: "60", effort: "moderate" as const };

    expect(activityAnswers({ ...draft, type: "sport", name: " " }, { id: ID, now })).toMatchObject({
      errors: { name: "Name it" },
    });
    expect(activityAnswers({ ...draft, type: "sport", name: " Football " }, { id: ID, now })).toMatchObject({
      activity: { type: "sport", name: "Football" },
    });
    expect(activityAnswers({ ...draft, type: "run", name: "Football" }, { id: ID, now })).not.toMatchObject({
      activity: { name: expect.anything() },
    });
  });

  it("says what's wrong with the minutes, the Effort and an end in the future", () => {
    const later = withEndTime(newActivityDraft(now, timeZone), new Date(2026, 10, 24, 22, 0));

    expect(activityAnswers({ ...later, minutes: "0" }, { id: ID, now })).toEqual({
      errors: {
        minutes: "Minutes must be more than 0",
        effort: "Pick how hard it was",
        endedAt: "The end can't be in the future",
      },
    });
    expect(activityAnswers({ ...later, minutes: "" }, { id: ID, now })).toMatchObject({
      errors: { minutes: "Give the minutes" },
    });
  });

  // Story 10: editing starts from the Activity as logged
  it("starts an edit from the Activity, keeping its end time", () => {
    const yoga: Activity = {
      id: ID,
      type: "other",
      name: "Yoga",
      minutes: 30,
      effort: "easy",
      date: "2026-11-22",
      endedAt: new Date(2026, 10, 22, 9, 0).toISOString(),
      loggedAt: now.toISOString(),
    };
    const draft = draftOf(yoga);

    expect(activityAnswers(draft, { id: ID, now })).toEqual({ activity: yoga });
    expect(localTime(withDay(draft, "2026-11-23", now).endedAt)).toEqual([23, 9, 0]);
  });
});

// Story 39: History's line for an Activity
describe("activityLine", () => {
  const run: Activity = {
    id: ID,
    type: "run",
    minutes: 45,
    effort: "moderate",
    date: "2026-11-24",
    endedAt: now.toISOString(),
    loggedAt: now.toISOString(),
  };

  it("names its type, minutes and Effort", () => {
    expect(activityLine(run)).toBe("Run · 45 min · Moderate");
  });

  it("names a sport or other Activity by its name", () => {
    expect(activityLine({ ...run, type: "sport", name: "Football", effort: "hard", minutes: 90 })).toBe(
      "Football · 90 min · Hard",
    );
  });
});

// Spec #246 stories 33 and 34, #250: an Activity's estimated kcal, from the latest Weigh-in, in History and its sheet
describe("activityKcalLine", () => {
  const draft = { ...newActivityDraft(now, timeZone), minutes: "45", effort: "moderate" as const };

  // A Moderate run (Compendium 12050, 9.3 METs) of 45 minutes at 80 kg: (9.3 − 1) × 80 × ¾ = 498 kcal
  it("estimates an Activity's kcal net of resting, from the body weight", () => {
    expect(activityKcalLine(draft, 80)).toBe("498 kcal");
    expect(activityKcalLine({ type: "run", minutes: 90, effort: "moderate" }, 100)).toBe("1,245 kcal");
  });

  it("has none until the minutes and Effort are given, or without a weight", () => {
    expect(activityKcalLine({ ...draft, minutes: "" }, 80)).toBeNull();
    expect(activityKcalLine({ ...draft, minutes: "0" }, 80)).toBeNull();
    expect(activityKcalLine({ ...draft, effort: null }, 80)).toBeNull();
    expect(activityKcalLine(draft, undefined)).toBeNull();
  });
});
