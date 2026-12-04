import { describe, expect, it } from "vitest";
import { isCardSwipe, swipedTo } from "./card-swipe";

const width = 390;

describe("isCardSwipe (#239)", () => {
  it("takes a sideways drag that starts inside the screen", () => {
    expect(isCardSwipe({ x0: 200, dx: -30, dy: 4 }, width)).toBe(true);
    expect(isCardSwipe({ x0: 200, dx: 30, dy: -6 }, width)).toBe(true);
  });

  it("leaves a drag from either edge to the system, as iOS's swipe-back", () => {
    expect(isCardSwipe({ x0: 8, dx: 60, dy: 0 }, width)).toBe(false);
    expect(isCardSwipe({ x0: width - 8, dx: -60, dy: 0 }, width)).toBe(false);
  });

  it("leaves a scroll and a tap to the card", () => {
    expect(isCardSwipe({ x0: 200, dx: 12, dy: 40 }, width)).toBe(false);
    expect(isCardSwipe({ x0: 200, dx: 4, dy: 0 }, width)).toBe(false);
  });
});

describe("swipedTo (#239)", () => {
  it("moves one card on past a quarter of the width, or with a flick", () => {
    expect(swipedTo({ index: 1, count: 4, dx: -120, vx: 0 }, width)).toBe(2);
    expect(swipedTo({ index: 1, count: 4, dx: 120, vx: 0 }, width)).toBe(0);
    expect(swipedTo({ index: 1, count: 4, dx: -30, vx: -0.8 }, width)).toBe(2);
  });

  it("springs back from a short drag, and past the first or last card", () => {
    expect(swipedTo({ index: 1, count: 4, dx: -60, vx: -0.1 }, width)).toBe(1);
    expect(swipedTo({ index: 0, count: 4, dx: 200, vx: 1 }, width)).toBe(0);
    expect(swipedTo({ index: 3, count: 4, dx: -200, vx: -1 }, width)).toBe(3);
  });
});
