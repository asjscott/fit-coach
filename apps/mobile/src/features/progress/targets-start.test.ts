import type { MeasuredTdee, TargetsStart } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { profileTargets, tdeeCard } from "./targets-start";

const start = (measuredTdee: MeasuredTdee, startingKcal = 2600, estimateKcal = 2600): TargetsStart => ({
  measuredTdee,
  estimateKcal,
  startingKcal,
  awaitingWeighIn: false,
});

// Worked out from data logged before Measured TDEE began: nothing moves until the user's next Weigh-in
const beforeFirstWeighIn = (measuredTdee: MeasuredTdee): TargetsStart => ({
  ...start(measuredTdee),
  awaitingWeighIn: true,
});

// Spec #214 stories 35 and 36: the TDEE card on Progress
describe("tdeeCard", () => {
  it("shows Measured TDEE once the targets start from it", () => {
    expect(tdeeCard(start({ kind: "value", kcal: 2850 }, 2850))).toEqual({
      headline: "Your data: 2,850 kcal a day",
      detail: "Your targets start from it, in place of your Activity Level's estimate of 2,600.",
    });
  });

  it("says the targets are still stepping towards it, 150 kcal a week", () => {
    expect(tdeeCard(start({ kind: "value", kcal: 2850 }, 2750))).toEqual({
      headline: "Your data: 2,850 kcal a day",
      detail: "Your targets are moving to it, 150 kcal a week: they start from 2,750 now.",
    });
  });

  it("says the targets start moving to it at the next Weigh-in, before one has moved them", () => {
    expect(tdeeCard(beforeFirstWeighIn({ kind: "value", kcal: 2850 }))).toEqual({
      headline: "Your data: 2,850 kcal a day",
      detail: "Your targets start moving to it at your next Weigh-in, 150 kcal a week: they start from 2,600 now.",
    });
  });

  it("says how many weeks with a Weigh-in it still needs", () => {
    expect(tdeeCard(start({ kind: "not_enough_weigh_ins", weighIns: 2, needed: 4 }))).toEqual({
      headline: "Needs a Weigh-in in 4 weeks and 3 weeks of food: 2 of 4 so far",
      detail: "Until then your targets start from your Activity Level's estimate, 2,600 kcal a day.",
    });
  });

  it("says how many of the 3 weeks' days the Weigh-ins span so far", () => {
    expect(tdeeCard(start({ kind: "under_3_weeks", days: 14 })).headline).toBe(
      "Needs a Weigh-in in 4 weeks and 3 weeks of food: 14 of 21 days so far",
    );
  });

  it("says how many days need food logged, rounding 80% up", () => {
    expect(tdeeCard(start({ kind: "under_80_percent_logged", loggedDays: 15, days: 21 })).headline).toBe(
      "Needs food logged on 17 of 21 days: 15 so far",
    );
    expect(tdeeCard(start({ kind: "under_80_percent_logged", loggedDays: 19, days: 25 })).headline).toBe(
      "Needs food logged on 20 of 25 days: 19 so far",
    );
  });

  it("shows an ignored value and why", () => {
    expect(tdeeCard(start({ kind: "outside_guard", kcal: 1650, estimateKcal: 2400 }, 2400, 2400))).toEqual({
      headline: "Your data gives 1,650 kcal a day, too far from the estimate to trust yet",
      detail: "Until then your targets start from your Activity Level's estimate, 2,400 kcal a day.",
    });
  });

  it("says the targets are stepping back to the estimate after the data stopped counting", () => {
    expect(tdeeCard(start({ kind: "under_80_percent_logged", loggedDays: 10, days: 28 }, 2750, 2600)).detail).toBe(
      "Your targets are moving back to your Activity Level's estimate of 2,600, 150 kcal a week: they start from 2,750 now.",
    );
  });
});

// Spec #214 stories 26 and 37: Profile's Targets row over the Activity Level, which stays the fallback
describe("profileTargets", () => {
  it("reads from your data with Measured TDEE in use", () => {
    expect(profileTargets(start({ kind: "value", kcal: 2850 }, 2850))).toEqual({
      value: "From your data (2,850 kcal)",
      note: null,
    });
  });

  it("reads moving to your data while the targets step towards it", () => {
    expect(profileTargets(start({ kind: "value", kcal: 2850 }, 2750)).value).toBe("Moving to your data (2,850 kcal)");
  });

  it("reads from the Activity Level until the next Weigh-in starts moving the targets", () => {
    expect(profileTargets(beforeFirstWeighIn({ kind: "value", kcal: 2850 }))).toEqual({
      value: "From your Activity Level",
      note: "Your data gives 2,850 kcal: your targets start moving to it at your next Weigh-in",
    });
  });

  it("reads from the Activity Level without Measured TDEE yet", () => {
    expect(profileTargets(start({ kind: "not_enough_weigh_ins", weighIns: 1, needed: 4 }))).toEqual({
      value: "From your Activity Level",
      note: null,
    });
  });

  it("says why an ignored value isn't used", () => {
    expect(profileTargets(start({ kind: "outside_guard", kcal: 1650, estimateKcal: 2400 }, 2400, 2400))).toEqual({
      value: "From your Activity Level",
      note: "Your data gives 1,650 kcal, too far from the estimate to trust yet",
    });
  });

  it("reads moving back while the targets step back to the estimate", () => {
    expect(profileTargets(start({ kind: "under_3_weeks", days: 7 }, 2750, 2600)).value).toBe(
      "Moving back to your Activity Level",
    );
  });
});
