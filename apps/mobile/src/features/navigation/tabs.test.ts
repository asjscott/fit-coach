import { describe, expect, it } from "vitest";
import { TABS } from "./tabs";

describe("TABS", () => {
  it("are Today, Food, Progress and Profile, in that order: the Exercise library is in Profile (#159, #162, #214)", () => {
    expect(TABS.map((tab) => tab.title)).toEqual(["Today", "Food", "Progress", "Profile"]);
    // Progress is History's route, which links to a Workout's detail open
    expect(TABS.map((tab) => tab.name)).toEqual(["index", "food", "history", "profile"]);
  });
});
