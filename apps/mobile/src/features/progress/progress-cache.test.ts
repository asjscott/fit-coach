import type { DeviceStorage } from "@fit/engines";
import { WeightTrend } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createProgressCache } from "./progress-cache";

function memoryStorage(): DeviceStorage & { keys(): string[] } {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
    keys: () => [...items.keys()],
  };
}

const trend: WeightTrend = {
  weighIns: [
    { date: "2026-09-02", week: "2026-08-31", kg: 80 },
    { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
  ],
  weeklyAverages: [
    { week: "2026-08-31", kg: 80 },
    { week: "2026-09-07", kg: 79.4 },
  ],
  sinceFirstKg: -0.6,
  lastFourWeeksKg: null,
  targetBand: null,
};

describe("Progress's copies on the phone", () => {
  it("has no copy of a chart until one is kept", async () => {
    const weight = createProgressCache(memoryStorage()).copy("weight", WeightTrend);

    expect(await weight.read()).toBeNull();
  });

  // Spec #214 story 8: offline, the chart it last loaded
  it("gives back the last response kept for a chart", async () => {
    const storage = memoryStorage();
    await createProgressCache(storage).copy("weight", WeightTrend).keep(trend);

    expect(await createProgressCache(storage).copy("weight", WeightTrend).read()).toEqual(trend);
  });

  it("keeps each chart's copy apart", async () => {
    const cache = createProgressCache(memoryStorage());
    await cache.copy("strength.goblet-squat", z.number()).keep(100);

    expect(await cache.copy("strength.push-up", z.number()).read()).toBeNull();
    expect(await cache.copy("strength.goblet-squat", z.number()).read()).toBe(100);
  });

  it("treats a copy this version of the app can't read as none", async () => {
    const storage = memoryStorage();
    await createProgressCache(storage)
      .copy("weight", z.object({ points: z.number() }))
      .keep({ points: 2 });

    expect(await createProgressCache(storage).copy("weight", WeightTrend).read()).toBeNull();
  });

  // A shared phone: one user's charts never show to the next
  it("forgets every chart's copy on sign-out, kept before the app last started too", async () => {
    const storage = memoryStorage();
    await storage.setItem("current-user", "{}");
    const before = createProgressCache(storage);
    await Promise.all([
      before.copy("weight", WeightTrend).keep(trend),
      before.copy("strength.goblet-squat", z.number()).keep(100),
      before.copy("strength.push-up", z.number()).keep(12),
    ]);

    await createProgressCache(storage).forgetAll();

    const after = createProgressCache(storage);
    expect(await after.copy("weight", WeightTrend).read()).toBeNull();
    expect(await after.copy("strength.push-up", z.number()).read()).toBeNull();
    expect(storage.keys()).toEqual(["current-user"]);
  });
});
