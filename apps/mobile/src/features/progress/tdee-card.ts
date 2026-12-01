import { MEASURED_TDEE_WEIGH_INS } from "@fit/engines";
import type { MeasuredTdee, TargetsStart } from "@fit/shared";
import { wholeNumber } from "../nutrition/format";

// The TDEE card on Progress and the Targets row on Profile (spec #214 stories 26, 35 to 37), from GET /user's
// targetsStart: Measured TDEE in use, not yet with what's missing, or ignored with its value and why

// The days between the first and last Weigh-in, and the share of them with food logged, Measured TDEE needs (ADR 0010)
const NEEDED_DAYS = 21;
const NEEDED_LOGGED_PERCENT = 80;

export type TdeeCard = { headline: string; detail: string };

function notYet(measuredTdee: Exclude<MeasuredTdee, { kind: "value" | "outside_guard" }>): string {
  switch (measuredTdee.kind) {
    case "not_enough_weigh_ins":
      return `Needs ${measuredTdee.needed} Weigh-ins and 3 weeks of food: ${measuredTdee.weighIns} of ${measuredTdee.needed} so far`;
    case "under_3_weeks":
      return `Needs ${MEASURED_TDEE_WEIGH_INS} Weigh-ins and 3 weeks of food: ${measuredTdee.days} of ${NEEDED_DAYS} days so far`;
    case "under_80_percent_logged": {
      const needed = Math.ceil((measuredTdee.days * NEEDED_LOGGED_PERCENT) / 100);
      return `Needs food logged on ${needed} of ${measuredTdee.days} days: ${measuredTdee.loggedDays} so far`;
    }
  }
}

export function tdeeCard({ measuredTdee, estimateKcal, startingKcal }: TargetsStart): TdeeCard {
  const estimate = wholeNumber(estimateKcal);
  const now = wholeNumber(startingKcal);
  if (measuredTdee.kind === "value") {
    return {
      headline: `Your data: ${wholeNumber(measuredTdee.kcal)} kcal a day`,
      detail:
        startingKcal === measuredTdee.kcal
          ? `Your targets start from it, in place of your Activity Level's estimate of ${estimate}.`
          : `Your targets are moving to it, 150 kcal a week: they start from ${now} now.`,
    };
  }
  const headline =
    measuredTdee.kind === "outside_guard"
      ? `Your data gives ${wholeNumber(measuredTdee.kcal)} kcal a day, too far from the estimate to trust yet`
      : notYet(measuredTdee);
  return {
    headline,
    detail:
      startingKcal === estimateKcal
        ? `Until then your targets start from your Activity Level's estimate, ${estimate} kcal a day.`
        : `Your targets are moving back to your Activity Level's estimate of ${estimate}, 150 kcal a week: they start from ${now} now.`,
  };
}

// Profile's Targets row: what the kcal start from, and why an ignored Measured TDEE isn't used
export type ProfileTargets = { value: string; note: string | null };

export function profileTargets({ measuredTdee, estimateKcal, startingKcal }: TargetsStart): ProfileTargets {
  if (measuredTdee.kind === "value") {
    const kcal = wholeNumber(measuredTdee.kcal);
    return {
      value:
        startingKcal === measuredTdee.kcal ? `From your data (${kcal} kcal)` : `Moving to your data (${kcal} kcal)`,
      note: null,
    };
  }
  return {
    value: startingKcal === estimateKcal ? "From your Activity Level" : "Moving back to your Activity Level",
    note:
      measuredTdee.kind === "outside_guard"
        ? `Your data gives ${wholeNumber(measuredTdee.kcal)} kcal, too far from the estimate to trust yet`
        : null,
  };
}
