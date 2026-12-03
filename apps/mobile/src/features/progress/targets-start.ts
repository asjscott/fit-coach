import {
  MEASURED_TDEE_DAYS,
  MEASURED_TDEE_LOGGED_PERCENT,
  MEASURED_TDEE_WEIGH_INS,
  WEEKLY_STEP_KCAL,
} from "@fit/engines";
import type { MeasuredTdee, TargetsStart } from "@fit/shared";
import { wholeNumber } from "../nutrition/format";

// Where the Daily Targets start from, in words, from GET /user's targetsStart: the TDEE card on Progress and the
// Targets row on Profile (spec #214 stories 26, 35 to 37). Measured TDEE in use, not yet with what's missing, or
// ignored with its value and why

export type TdeeCard = { headline: string; detail: string };

const NEEDS = `Needs a Weigh-in in ${MEASURED_TDEE_WEIGH_INS} weeks and ${MEASURED_TDEE_DAYS / 7} weeks of food`;
const STEP = `${WEEKLY_STEP_KCAL} kcal a week`;

function notYet(measuredTdee: Exclude<MeasuredTdee, { kind: "value" | "outside_guard" }>): string {
  switch (measuredTdee.kind) {
    case "not_enough_weigh_ins":
      return `${NEEDS}: ${measuredTdee.weighIns} of ${MEASURED_TDEE_WEIGH_INS} so far`;
    case "under_3_weeks":
      return `${NEEDS}: ${measuredTdee.days} of ${MEASURED_TDEE_DAYS} days so far`;
    case "under_80_percent_logged": {
      const needed = Math.ceil((measuredTdee.days * MEASURED_TDEE_LOGGED_PERCENT) / 100);
      return `Needs food logged on ${needed} of ${measuredTdee.days} days: ${measuredTdee.loggedDays} so far`;
    }
  }
}

function valueDetail({ estimateKcal, startingKcal, awaitingWeighIn }: TargetsStart, kcal: number) {
  const now = wholeNumber(startingKcal);
  if (awaitingWeighIn)
    return `Your targets start moving to it at your next Weigh-in, ${STEP}: they start from ${now} now.`;
  return startingKcal === kcal
    ? `Your targets start from it, in place of your Activity Level's estimate of ${wholeNumber(estimateKcal)}.`
    : `Your targets are moving to it, ${STEP}: they start from ${now} now.`;
}

export function tdeeCard(start: TargetsStart): TdeeCard {
  const { measuredTdee, estimateKcal, startingKcal } = start;
  if (measuredTdee.kind === "value") {
    return {
      headline: `Your data: ${wholeNumber(measuredTdee.kcal)} kcal a day`,
      detail: valueDetail(start, measuredTdee.kcal),
    };
  }
  const estimate = wholeNumber(estimateKcal);
  const headline =
    measuredTdee.kind === "outside_guard"
      ? `Your data gives ${wholeNumber(measuredTdee.kcal)} kcal a day, too far from the estimate to trust yet`
      : notYet(measuredTdee);
  return {
    headline,
    detail:
      startingKcal === estimateKcal
        ? `Until then your targets start from your Activity Level's estimate, ${estimate} kcal a day.`
        : `Your targets are moving back to your Activity Level's estimate of ${estimate}, ${STEP}: they start from ${wholeNumber(startingKcal)} now.`,
  };
}

// Profile's Targets row: what the kcal start from, and why Measured TDEE isn't used yet
export type ProfileTargets = { value: string; note: string | null };

export function profileTargets({
  measuredTdee,
  estimateKcal,
  startingKcal,
  awaitingWeighIn,
}: TargetsStart): ProfileTargets {
  if (measuredTdee.kind === "value" && awaitingWeighIn) {
    return {
      value: "From your Activity Level",
      note: `Your data gives ${wholeNumber(measuredTdee.kcal)} kcal: your targets start moving to it at your next Weigh-in`,
    };
  }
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
