import { bodyWeightAnswer, bodyWeightInUnit, bodyWeightKg, type WeightUnit } from "@fit/shared";

// A Goal Weight typed in the user's unit (spec #226 story 56), a comma taken as a decimal point, as the kg to save: its
// exact kg, or the stored kg when the answer is the one shown for it. Inside the body weight's range, or what's wrong
export function goalWeightAnswer(
  text: string,
  unit: WeightUnit,
  storedKg?: number,
): { kg: number } | { error: string } {
  if (text.trim() === "") return { error: "Enter your Goal Weight" };
  const answer = bodyWeightAnswer(unit).safeParse(Number(text.replace(",", ".")));
  if (!answer.success) return { error: answer.error.issues[0]!.message };
  return { kg: bodyWeightKg(answer.data, unit, storedKg) };
}

// The Goal Weight in the user's unit, to a tenth: "165 lb", or "Not set" without one
export const goalWeightValue = (kg: number | undefined, unit: WeightUnit) =>
  kg === undefined ? "Not set" : `${bodyWeightInUnit(kg, unit)} ${unit}`;
