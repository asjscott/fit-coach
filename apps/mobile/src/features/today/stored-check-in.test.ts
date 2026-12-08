import type { DeviceStorage } from "@fit/engines";
import { describe, expect, it } from "vitest";
import { createStoredCheckIn } from "./stored-check-in";

function memoryStorage(): DeviceStorage {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  };
}

const checkIn = { sleep: 1, energy: 2, soreness: 5 };
const morning = new Date(2026, 10, 9, 7, 30);
const evening = new Date(2026, 10, 9, 22, 0);
const nextMorning = new Date(2026, 10, 10, 7, 30);

describe("today's check-in on the phone", () => {
  it("is null before the user checks in", async () => {
    expect(await createStoredCheckIn(memoryStorage()).read(morning)).toBeNull();
  });

  it("survives a restart the same day", async () => {
    const storage = memoryStorage();
    await createStoredCheckIn(storage).keep(checkIn, morning);

    expect(await createStoredCheckIn(storage).read(evening)).toEqual(checkIn);
  });

  it("is forgotten the next day", async () => {
    const storage = memoryStorage();
    await createStoredCheckIn(storage).keep(checkIn, morning);

    expect(await createStoredCheckIn(storage).read(nextMorning)).toBeNull();
  });

  it("is the latest one when the user changes it", async () => {
    const stored = createStoredCheckIn(memoryStorage());
    await stored.keep(checkIn, morning);
    await stored.keep({ sleep: 4, energy: 4, soreness: 2 }, evening);

    expect(await stored.read(evening)).toEqual({ sleep: 4, energy: 4, soreness: 2 });
  });

  it("is null when what's stored doesn't parse", async () => {
    const storage = memoryStorage();
    await storage.setItem("today.checkIn", JSON.stringify({ date: "2026-11-09", sleep: 9 }));

    expect(await createStoredCheckIn(storage).read(morning)).toBeNull();
  });
});

// React Native's AppState, moved between foreground and background by the test
function fakeAppState() {
  const listeners = new Set<(state: string) => void>();
  return {
    addEventListener: (_type: "change", listener: (state: string) => void) => {
      listeners.add(listener);
      return { remove: () => void listeners.delete(listener) };
    },
    goTo: (state: string) => listeners.forEach((listener) => listener(state)),
  };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

// #243: left open overnight, the app comes back to the front on a new day
describe("today's check-in, followed while Today is open", () => {
  it("is read again each time the app comes to the front, so yesterday's is gone the next morning", async () => {
    const storage = memoryStorage();
    await createStoredCheckIn(storage).keep(checkIn, morning);
    const appState = fakeAppState();
    let now = morning;
    const seen: unknown[] = [];

    const stop = createStoredCheckIn(storage).follow(
      appState,
      () => now,
      (read) => seen.push(read),
    );
    await settled();
    now = nextMorning;
    appState.goTo("background");
    appState.goTo("active");
    await settled();
    stop();
    appState.goTo("active");
    await settled();

    expect(seen).toEqual([checkIn, null]);
  });

  it("drops a read that started before the user checked in, so it can't bring the card back", async () => {
    const stored = createStoredCheckIn(memoryStorage());
    const seen: unknown[] = [];

    const stop = stored.follow(
      fakeAppState(),
      () => morning,
      (read) => seen.push(read),
    );
    await stored.keep(checkIn, morning);
    await settled();
    stop();

    expect(seen).toEqual([]);
  });
});
