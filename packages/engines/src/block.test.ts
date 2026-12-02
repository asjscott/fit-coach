import { describe, expect, it } from "vitest";
import { blocksUntil, weekOfBlock } from "./block";

// B started on Wednesday 4 November 2026, in New York
const assessment = { lastStartedAt: "2026-11-04T23:00:00.000Z" };
const timeZone = "America/New_York";
const at = (iso: string) => new Date(iso);

describe("weekOfBlock", () => {
  it("is week 1 on the Monday of the week the Assessment finished", () => {
    expect(weekOfBlock(assessment, at("2026-11-02T14:00:00Z"), timeZone)).toEqual({ week: 1, deload: false });
  });

  it("is still week 1 on that week's Sunday, and week 2 the next day", () => {
    expect(weekOfBlock(assessment, at("2026-11-08T20:00:00Z"), timeZone)).toEqual({ week: 1, deload: false });
    expect(weekOfBlock(assessment, at("2026-11-09T14:00:00Z"), timeZone)).toEqual({ week: 2, deload: false });
  });

  it("makes week 5 the deload week", () => {
    expect(weekOfBlock(assessment, at("2026-11-29T20:00:00Z"), timeZone)).toEqual({ week: 4, deload: false });
    expect(weekOfBlock(assessment, at("2026-11-30T14:00:00Z"), timeZone)).toEqual({ week: 5, deload: true });
    expect(weekOfBlock(assessment, at("2026-12-06T20:00:00Z"), timeZone)).toEqual({ week: 5, deload: true });
  });

  it("starts the next Block the Monday after the deload week, with no retake", () => {
    expect(weekOfBlock(assessment, at("2026-12-07T14:00:00Z"), timeZone)).toEqual({ week: 1, deload: false });
    expect(weekOfBlock(assessment, at("2027-01-04T14:00:00Z"), timeZone)).toEqual({ week: 5, deload: true });
    expect(weekOfBlock(assessment, at("2027-01-11T14:00:00Z"), timeZone)).toEqual({ week: 1, deload: false });
  });

  it("turns the week at Monday in the user's timezone, not UTC's", () => {
    // B started on Monday 2 November in Auckland, while it was still Sunday 1 November in UTC
    const auckland = { lastStartedAt: "2026-11-01T19:00:00.000Z" };
    const timeZone = "Pacific/Auckland";
    expect(weekOfBlock(auckland, at("2026-11-08T10:30:00Z"), timeZone)).toEqual({ week: 1, deload: false });
    // Monday 9 November in Auckland, still Sunday 8 November in UTC
    expect(weekOfBlock(auckland, at("2026-11-08T11:30:00Z"), timeZone)).toEqual({ week: 2, deload: false });
  });

  it("restarts at week 1 for a newer Assessment, even part-way through a Block", () => {
    expect(weekOfBlock(assessment, at("2026-11-18T14:00:00Z"), timeZone)).toEqual({ week: 3, deload: false });
    // Retaken on Tuesday 17 November
    const retake = { lastStartedAt: "2026-11-17T23:00:00.000Z" };
    expect(weekOfBlock(retake, at("2026-11-18T14:00:00Z"), timeZone)).toEqual({ week: 1, deload: false });
    expect(weekOfBlock(retake, at("2026-12-14T14:00:00Z"), timeZone)).toEqual({ week: 5, deload: true });
  });

  it("is week 1 when the clock reads a week before the Assessment's", () => {
    expect(weekOfBlock(assessment, at("2026-10-28T14:00:00Z"), timeZone)).toEqual({ week: 1, deload: false });
  });

  it("is no week before the first Assessment", () => {
    expect(weekOfBlock(null, at("2026-11-02T14:00:00Z"), timeZone)).toBeNull();
  });
});

// The strength graph's Blocks and deload weeks (spec #214 stories 59 and 60, #220), worked out as weekOfBlock does at
// each week: from each Assessment's week until the next's, a Block every BLOCK_WEEKS weeks with its last the deload
describe("blocksUntil", () => {
  it("has no Blocks before the first Assessment", () => {
    expect(blocksUntil([], at("2026-11-02T14:00:00Z"), timeZone)).toEqual({ blockStarts: [], deloadWeeks: [] });
  });

  it("starts a Block on the Monday of the Assessment's week, with no deload week before it comes", () => {
    expect(blocksUntil([assessment], at("2026-11-29T20:00:00Z"), timeZone)).toEqual({
      blockStarts: ["2026-11-02"],
      deloadWeeks: [],
    });
  });

  it("shades the deload week from its Monday, the whole week while it's under way", () => {
    expect(blocksUntil([assessment], at("2026-11-30T14:00:00Z"), timeZone)).toEqual({
      blockStarts: ["2026-11-02"],
      deloadWeeks: [{ from: "2026-11-30", to: "2026-12-06" }],
    });
  });

  it("repeats the Block every 5 weeks with no retake", () => {
    expect(blocksUntil([assessment], at("2027-01-11T14:00:00Z"), timeZone)).toEqual({
      blockStarts: ["2026-11-02", "2026-12-07", "2027-01-11"],
      deloadWeeks: [
        { from: "2026-11-30", to: "2026-12-06" },
        { from: "2027-01-04", to: "2027-01-10" },
      ],
    });
  });

  it("starts a new Block at a retake, ending the one before early and its deload week with it", () => {
    // Retaken on Tuesday 17 November, in week 3, then again on Wednesday 6 January, in week 3 of the Block after the
    // first retake's (Mondays 16 November and 21 December), whose deload week never comes
    const retakes = [{ lastStartedAt: "2026-11-17T23:00:00.000Z" }, { lastStartedAt: "2027-01-06T15:00:00.000Z" }];
    expect(blocksUntil([...retakes, assessment], at("2027-01-20T14:00:00Z"), timeZone)).toEqual({
      blockStarts: ["2026-11-02", "2026-11-16", "2026-12-21", "2027-01-04"],
      deloadWeeks: [{ from: "2026-12-14", to: "2026-12-20" }],
    });
  });

  it("starts one Block for two Assessments in the same week", () => {
    const sameWeek = { lastStartedAt: "2026-11-06T15:00:00.000Z" };
    expect(blocksUntil([assessment, sameWeek], at("2026-11-10T14:00:00Z"), timeZone).blockStarts).toEqual([
      "2026-11-02",
    ]);
  });

  it("turns the weeks at Monday in the user's timezone", () => {
    // Monday 2 November in Auckland, still Sunday 1 November in UTC
    const auckland = { lastStartedAt: "2026-11-01T19:00:00.000Z" };
    expect(blocksUntil([auckland], at("2026-11-29T11:30:00Z"), "Pacific/Auckland")).toEqual({
      blockStarts: ["2026-11-02"],
      deloadWeeks: [{ from: "2026-11-30", to: "2026-12-06" }],
    });
  });
});
