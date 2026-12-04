import { describe, expect, it } from "vitest";
import { NO_EQUIPMENT } from "./equipment";
import { WARM_UP_CHANGE_SECONDS, warmUpHold, warmUpMoves, warmUpSeconds, type WarmUpOptions } from "./warm-up";

const withBand = { ...NO_EQUIPMENT, tags: ["loop_bands" as const] };
const legs = ["goblet-squat", "glute-bridge", "goblet-squat"];
const upper = ["push-up", "inverted-row", "push-up"];

const moves = (options: Partial<WarmUpOptions>) =>
  warmUpMoves({ slugs: [], equipmentProfile: NO_EQUIPMENT, injuries: [], ...options });
const slugsOf = (options: Partial<WarmUpOptions>) => moves(options).map(({ slug }) => slug);

// The dynamic Recovery Exercises the warm-up may use, and the new Warm-up Exercises (#240)
const LOWER = ["leg-swings", "warm-up-squats", "hip-hinges", "ankle-rocks", "90-90-switch"];
const UPPER = ["arm-circles", "wall-slides", "warm-up-band-pull-aparts"];
const FULL = ["cat-cow", "worlds-greatest-stretch"];

describe("warmUpMoves (#240)", () => {
  it("is 6 to 8 moves filling about 5 minutes, whatever the Workout", () => {
    for (const slugs of [legs, upper, [...legs, ...upper], []])
      for (const equipmentProfile of [NO_EQUIPMENT, withBand]) {
        const chosen = moves({ slugs, equipmentProfile });
        expect(chosen.length).toBeGreaterThanOrEqual(6);
        expect(chosen.length).toBeLessThanOrEqual(8);
        expect(warmUpSeconds(chosen)).toBeGreaterThanOrEqual(270);
        expect(warmUpSeconds(chosen)).toBeLessThanOrEqual(330);
      }
  });

  it("takes only moving moves, never a static stretch, each 30 to 40 s", () => {
    const all = [...new Set([legs, upper, []].flatMap((slugs) => slugsOf({ slugs, equipmentProfile: withBand })))];
    expect(all.every((slug) => [...LOWER, ...UPPER, ...FULL].includes(slug))).toBe(true);
    for (const { seconds, sides } of moves({ slugs: legs })) {
      expect(seconds * sides).toBeGreaterThanOrEqual(30);
      expect(seconds * sides).toBeLessThanOrEqual(40);
    }
  });

  it("warms the hips and ankles for squats and hinges, with a little full body first", () => {
    const chosen = slugsOf({ slugs: legs });
    expect(FULL).toContain(chosen[0]);
    expect(chosen.filter((slug) => UPPER.includes(slug))).toEqual([]);
    expect(chosen).toEqual(expect.arrayContaining(["leg-swings", "warm-up-squats", "hip-hinges"]));
  });

  it("warms the shoulders and upper back for pushes and pulls", () => {
    const chosen = slugsOf({ slugs: upper, equipmentProfile: withBand });
    expect(FULL).toContain(chosen[0]);
    expect(chosen).toEqual(expect.arrayContaining(UPPER));
  });

  it("covers both halves for a Workout of both, or one with no Exercises yet", () => {
    for (const slugs of [[...legs, ...upper], []]) {
      const chosen = slugsOf({ slugs, equipmentProfile: withBand });
      expect(chosen.some((slug) => LOWER.includes(slug))).toBe(true);
      expect(chosen.some((slug) => UPPER.includes(slug))).toBe(true);
    }
  });

  it("picks band pull-aparts only when the user's Equipment has a band", () => {
    expect(slugsOf({ slugs: upper })).not.toContain("warm-up-band-pull-aparts");
    expect(slugsOf({ slugs: upper, equipmentProfile: withBand })).toContain("warm-up-band-pull-aparts");
  });

  it("leaves out the moves an injury rules out", () => {
    const chosen = slugsOf({ slugs: legs, injuries: ["knee"] });
    expect(chosen).not.toContain("warm-up-squats");
    expect(chosen).not.toContain("ankle-rocks");
  });
});

describe("warmUpHold (#240)", () => {
  it("times a move as the guided flow does, with 5 s to change before each side", () => {
    expect(WARM_UP_CHANGE_SECONDS).toBe(5);
    expect(warmUpHold({ slug: "leg-swings", seconds: 20, sides: 2 })).toEqual({
      leadInSeconds: 5,
      sides: 2,
      ends: "at-target",
      target: { min: 20 },
    });
    expect(
      warmUpSeconds([
        { slug: "leg-swings", seconds: 20, sides: 2 },
        { slug: "arm-circles", seconds: 35, sides: 1 },
      ]),
    ).toBe(90);
  });
});
