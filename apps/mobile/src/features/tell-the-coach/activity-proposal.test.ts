import type { ActivityProposal } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { activityAnswers } from "../activities/activity-form";
import { activityProposalWhen, proposalsCount, proposedActivityDraft } from "./activity-proposal";

// 8:30 pm on Tuesday 24 November 2026, on the phone's clock
const now = new Date(2026, 10, 24, 20, 30);
const ID = "3b241101-e2bb-4255-8caf-4136c566a962";

// "ran 10k yesterday after work", its minutes and Effort guessed
const run: ActivityProposal = {
  type: "run",
  minutes: 55,
  effort: "moderate",
  date: "2026-11-23",
  endTime: "18:00",
  guessed: ["minutes", "effort"],
};

describe("a proposed Activity on the confirm screen", () => {
  // Spec #246 story 16: "after work" ends at 6 pm on its day
  it("ends at the time the words gave, on its day, and logs as an Activity", () => {
    const draft = proposedActivityDraft(run, now);

    expect(activityAnswers(draft, { id: ID, now })).toEqual({
      activity: {
        id: ID,
        type: "run",
        minutes: 55,
        effort: "moderate",
        date: "2026-11-23",
        endedAt: new Date(2026, 10, 23, 18, 0).toISOString(),
        loggedAt: now.toISOString(),
      },
    });
  });

  // As the Log activity sheet ends one (story 7): now for today, 6 pm for an earlier day
  it("ends now today, or at 6 pm on an earlier day, when the words didn't say when", () => {
    const unsaid = { ...run, endTime: undefined };

    expect(proposedActivityDraft({ ...unsaid, date: "2026-11-24" }, now).endedAt).toEqual(now);
    expect(proposedActivityDraft(unsaid, now).endedAt).toEqual(new Date(2026, 10, 23, 18, 0));
  });

  it("asks for the name of a sport the words didn't name, and won't log an end in the future", () => {
    const sport = proposedActivityDraft({ ...run, type: "sport", date: "2026-11-24", endTime: "21:00" }, now);

    expect(activityAnswers(sport, { id: ID, now })).toEqual({
      errors: { name: "Name it", endedAt: "The end can't be in the future" },
    });
  });

  it("says its day and when it ended", () => {
    expect(activityProposalWhen(proposedActivityDraft(run, now), "2026-11-24")).toBe("Yesterday · ended 6:00 PM");
  });
});

describe("proposalsCount", () => {
  // What Log and its toast count, foods first as the screen lists them
  it("counts the foods and Activities, leaving out what there's none of", () => {
    expect(proposalsCount(1, 0)).toBe("1 food");
    expect(proposalsCount(0, 2)).toBe("2 activities");
    expect(proposalsCount(2, 1)).toBe("2 foods and 1 activity");
  });

  // The toast is a sentence, so it capitalises Activity (CODING_STANDARDS.md); the Log button stays in sentence case
  it("capitalises Activities in a sentence", () => {
    expect(proposalsCount(0, 1, "sentence")).toBe("1 Activity");
    expect(proposalsCount(2, 3, "sentence")).toBe("2 foods and 3 Activities");
  });
});
