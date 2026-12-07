import type { TrainingLoad, TrainingLoadDay } from "@fit/shared";
import { weighInDateLabel } from "../nutrition/weigh-in";
import { signed } from "../../utils/signed";
import { type ChartRange, lineChart } from "./chart";

// The three lines, in the order the legend and headline name them (GLOSSARY.md)
export const TRAINING_LOAD_LINES = [
  { id: "fitness", label: "Fitness" },
  { id: "recentLoad", label: "Recent Load" },
  { id: "form", label: "Form" },
] as const satisfies readonly { id: keyof TrainingLoadDay; label: string }[];
export type TrainingLoadLine = (typeof TRAINING_LOAD_LINES)[number]["id"];

const WAIT = "4 weeks after your first workout or activity";

// Training Load on Progress (spec #246 stories 47 and 48, ADR 0012): Fitness, Recent Load and Form as lines over the
// range, today's as its headline, Form signed as below zero means doing more than usual. Until 4 weeks of history, when
// it will show
export function trainingLoadView(load: TrainingLoad, range: ChartRange, today: string) {
  if (load.state === "waiting") {
    return {
      kind: "waiting" as const,
      message: load.from ? `Shows from ${weighInDateLabel(load.from)}, ${WAIT}.` : `Shows ${WAIT}.`,
    };
  }
  const latest = load.days.at(-1);
  return {
    kind: "chart" as const,
    chart: lineChart({
      points: [],
      series: TRAINING_LOAD_LINES.map(({ id }) => ({
        id,
        points: load.days.map((day) => ({ date: day.date, value: day[id] })),
      })),
      range,
      today,
    }),
    today: TRAINING_LOAD_LINES.map(({ id, label }) => {
      const value = Math.round(latest?.[id] ?? 0);
      return { id, label, value: id === "form" ? signed(value) : value.toLocaleString() };
    }),
  };
}
