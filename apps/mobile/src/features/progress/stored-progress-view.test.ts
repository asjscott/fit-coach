import type { DeviceStorage } from "@fit/engines";
import { describe, expect, it } from "vitest";
import { createStoredProgressView } from "./stored-progress-view";

function memoryStorage(): DeviceStorage {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  };
}

describe("the Progress tab's view on the phone", () => {
  // Spec #214 story 3
  it("is Progress the first time", async () => {
    expect(await createStoredProgressView(memoryStorage()).read()).toBe("progress");
  });

  // Spec #214 story 4
  it("is the view last chosen", async () => {
    const storage = memoryStorage();
    await createStoredProgressView(storage).keep("history");

    expect(await createStoredProgressView(storage).read()).toBe("history");
  });

  it("is Progress when the kept choice can't be read", async () => {
    const storage = memoryStorage();
    await storage.setItem("progress-tab.view", JSON.stringify("charts"));

    expect(await createStoredProgressView(storage).read()).toBe("progress");
  });
});
