import type { ActivityProposal } from "@fit/shared";
import { withDay, withEndTime, type ActivityDraft } from "../activities/activity-form";
import { dayStepLabel } from "../food/today-so-far";
import { timeLabel } from "../workouts/format";
import { daysBetween } from "./proposal";

// A proposed Activity as the Log activity sheet's answers (spec #246 stories 15 to 17), so the confirm screen edits and
// checks it as that sheet does. It ends at the time the words gave on its day, otherwise as the sheet would end it
export function proposedActivityDraft(proposal: ActivityProposal, now: Date): ActivityDraft {
  const draft = withDay(
    {
      type: proposal.type,
      name: proposal.name ?? "",
      minutes: String(proposal.minutes),
      effort: proposal.effort,
      date: proposal.date,
      endedAt: now,
      endTimeChosen: false,
    },
    proposal.date,
    now,
  );
  if (!proposal.endTime) return draft;
  const [hours, minutes] = proposal.endTime.split(":").map(Number);
  return withEndTime(draft, new Date(2000, 0, 1, hours, minutes));
}

// "Yesterday · ended 6:00 PM": when a proposed Activity will be logged for
export const activityProposalWhen = ({ date, endedAt }: Pick<ActivityDraft, "date" | "endedAt">, today: string) =>
  `${dayStepLabel(daysBetween(date, today))} · ended ${timeLabel(endedAt.toISOString())}`;

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "2 foods and 1 activity": what Log logs and its toast says was logged, leaving out what there's none of
export const proposalsCount = (foods: number, activities: number) =>
  [
    ...(foods ? [counted(foods, "food", "foods")] : []),
    ...(activities ? [counted(activities, "activity", "activities")] : []),
  ].join(" and ");
