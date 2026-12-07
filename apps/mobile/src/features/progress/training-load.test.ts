import { describe, expect, it } from "vitest";
import { trainingLoadView } from "./training-load";

const day = (date: string, fitness: number, recentLoad: number) => ({
  date,
  load: 0,
  fitness,
  recentLoad,
  form: Math.round((fitness - recentLoad) * 10) / 10,
});

// Spec #246 stories 47 and 48, #252: Training Load on Progress
describe("the Training Load chart", () => {
  it("says it waits for a first Workout or Activity, then when it will show", () => {
    expect(trainingLoadView({ state: "waiting", from: null }, "all", "2026-11-02")).toEqual({
      kind: "waiting",
      message: "Shows 4 weeks after your first workout or activity.",
    });
    expect(trainingLoadView({ state: "waiting", from: "2026-11-30" }, "all", "2026-11-02")).toEqual({
      kind: "waiting",
      message: expect.stringMatching(/^Shows from .*30.*, 4 weeks after your first workout or activity\.$/),
    });
  });

  it("draws Fitness, Recent Load and Form, with today's as its headline, Form signed", () => {
    const view = trainingLoadView(
      { state: "ready", days: [day("2026-11-29", 40.2, 30), day("2026-11-30", 41.6, 55.4)] },
      "all",
      "2026-11-30",
    );

    if (view.kind !== "chart") throw new Error("expected the chart");
    expect(view.chart.series.map((series) => series.id)).toEqual(["fitness", "recentLoad", "form"]);
    expect(view.chart.series[0]!.line).toHaveLength(2);
    expect(view.today).toEqual([
      { id: "fitness", label: "Fitness", value: "42" },
      { id: "recentLoad", label: "Recent Load", value: "55" },
      { id: "form", label: "Form", value: "−14" },
    ]);
  });
});
