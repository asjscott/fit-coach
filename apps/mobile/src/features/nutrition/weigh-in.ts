import { localDateOf, loggableDates, mondayOfDate, weekdayOf } from "@fit/engines";
import {
  BodyFatPercent,
  bodyWeightAnswer,
  DEFAULT_WEIGH_IN_DAY,
  waistAnswer,
  type WeighIn,
  type WeighInUpload,
  type Weekday,
  type WeightUnit,
} from "@fit/shared";
import { weekdayLabel } from "../workouts/format";

// Whether Today asks for a Weigh-in (spec #158 stories 12 and 13, #226 story 3): on the Weigh-in Day, until the week
// has one. Worked out from the latest Weigh-in's date, the latest by date, rather than the user's weighedInThisWeek,
// since the phone's copy of the user can be from last week
export function showsWeighInReminder({
  weighInDay = DEFAULT_WEIGH_IN_DAY,
  latestWeighIn,
  now,
  timeZone,
}: {
  weighInDay: Weekday | undefined;
  latestWeighIn: WeighIn | null;
  now: Date;
  timeZone: string;
}) {
  const today = localDateOf(now, timeZone);
  if (weekdayOf(today) !== weighInDay) return false;
  return !latestWeighIn || mondayOfDate(latestWeighIn.date) !== mondayOfDate(today);
}

// The Weigh-in form's answers as typed: the weight, and the optional Waist and Body Fat %, each blank when not given
export type WeighInText = { weight: string; waist: string; bodyFat: string };

// A number as typed, with a comma for a decimal point taken too; undefined when blank
const typed = (text: string) => (text.trim() === "" ? undefined : Number(text.replace(",", ".")));

// The Weigh-in to send, the weight in the user's unit and the Waist in the one that goes with it (spec #226 stories 5
// to 8), or what's wrong with each answer that's out of range, by field
export function weighInAnswers(
  text: WeighInText,
  unit: WeightUnit,
): { upload: WeighInUpload } | { errors: Partial<Record<keyof WeighInText, string>> } {
  const weight = bodyWeightAnswer(unit).safeParse(typed(text.weight));
  const waist = waistAnswer(unit).optional().safeParse(typed(text.waist));
  const bodyFat = BodyFatPercent.optional().safeParse(typed(text.bodyFat));
  if (weight.success && waist.success && bodyFat.success) {
    return {
      upload: {
        weight: weight.data,
        unit,
        ...(waist.data !== undefined && { waist: waist.data }),
        ...(bodyFat.data !== undefined && { bodyFatPercent: bodyFat.data }),
      },
    };
  }
  return {
    errors: {
      ...(!weight.success && { weight: weight.error.issues[0]!.message }),
      ...(!waist.success && { waist: waist.error.issues[0]!.message }),
      ...(!bodyFat.success && { bodyFat: bodyFat.error.issues[0]!.message }),
    },
  };
}

// A local date at noon on the phone, so formatting it shows its own calendar day wherever the phone is
export const onPhone = (date: string) => new Date(`${date}T12:00:00`);

// When a Weigh-in was taken, in the phone's language: "Mon 16 Nov"
export const weighInDateLabel = (date: string) =>
  onPhone(date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export type WeighInDay = { date: string; label: string };

// The days a Weigh-in can be logged for, newest first: "Today", "Yesterday", then the weekday
export const weighInDays = (now: Date, timeZone: string): WeighInDay[] =>
  loggableDates(now, timeZone).map((date, i) => ({
    date,
    label: i === 0 ? "Today" : i === 1 ? "Yesterday" : weekdayLabel(onPhone(date)),
  }));
