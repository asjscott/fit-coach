import { describe, expect, it, vi } from "vitest";
import { refreshAll } from "./pull-to-refresh";

// RA1: pulling Today down reloads everything a visit reloads
describe("refreshAll", () => {
  it("runs every reload and waits for the slow ones", async () => {
    let finished = false;
    const quick = vi.fn();
    const slow = vi.fn(() => new Promise<void>((resolve) => setTimeout(() => ((finished = true), resolve()), 10)));

    await refreshAll([quick, slow]);

    expect(quick).toHaveBeenCalledOnce();
    expect(finished).toBe(true);
  });

  it("still waits for the others when one fails, and doesn't throw", async () => {
    let finished = false;
    const failing = () => Promise.reject(new Error("offline"));
    const slow = () => new Promise<void>((resolve) => setTimeout(() => ((finished = true), resolve()), 10));

    await expect(refreshAll([failing, slow])).resolves.toBeUndefined();
    expect(finished).toBe(true);
  });
});
