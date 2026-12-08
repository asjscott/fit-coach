import type { WithId } from "mongodb";
import { Activity, isNamedActivityType, type ActivitiesQuery, type ActivityChange } from "@fit/shared";
import { db } from "./db";

// An Activity (GLOSSARY.md, ADR 0012) as stored: its end and when it was logged are Dates, so they sort and compare by
// time. uploadedAt is the first upload
type ActivityDoc = Omit<Activity, "endedAt" | "loggedAt"> & {
  clerkUserId: string;
  endedAt: Date;
  loggedAt: Date;
  uploadedAt: Date;
};

export const activities = db.collection<ActivityDoc>("activities");

export async function ensureActivityIndexes() {
  // The phone generates the id, so a retried upload finds the Activity it already sent
  await activities.createIndex({ clerkUserId: 1, id: 1 }, { unique: true });
  // History, newest first; the Fatigue, Rest Day and summaries read Activities by end time too
  await activities.createIndex({ clerkUserId: 1, endedAt: -1, id: -1 });
}

// Only a sport or other Activity keeps its name
const nameOf = ({ type, name }: Pick<Activity, "type" | "name">) =>
  isNamedActivityType(type) && name !== undefined ? { name } : {};

// Idempotent on the Activity id: returns the stored Activity if this user already uploaded it
export async function createActivity(clerkUserId: string, sent: Activity) {
  const { name, ...rest } = sent;
  const result = await activities.findOneAndUpdate(
    { clerkUserId, id: sent.id },
    {
      $setOnInsert: {
        ...rest,
        ...nameOf({ type: sent.type, name }),
        clerkUserId,
        endedAt: new Date(sent.endedAt),
        loggedAt: new Date(sent.loggedAt),
        uploadedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after", includeResultMetadata: true },
  );
  if (!result.value) throw new Error("Failed to create activity");
  return {
    activity: toActivity(result.value),
    created: !result.lastErrorObject?.updatedExisting,
    uploadedAt: result.value.uploadedAt,
  };
}

// Replaces what the user entered, keeping the id and when it was first logged; null when it isn't theirs or doesn't
// exist
export async function changeActivity(clerkUserId: string, id: string, change: ActivityChange) {
  const { name: typed, ...rest } = change;
  const name = nameOf({ type: change.type, name: typed });
  const doc = await activities.findOneAndUpdate(
    { clerkUserId, id },
    {
      $set: { ...rest, ...name, endedAt: new Date(change.endedAt) },
      ...(!("name" in name) && { $unset: { name: "" } }),
    },
    { returnDocument: "after" },
  );
  return doc && toActivity(doc);
}

// One of the user's Activities, or null when it isn't theirs or doesn't exist
export async function findActivity(clerkUserId: string, id: string): Promise<Activity | null> {
  const doc = await activities.findOne({ clerkUserId, id });
  return doc && toActivity(doc);
}

// Where a page starts: after the Activity at (before, beforeId) in newest-first order, as for Workouts
function afterCursor({ before, beforeId }: ActivitiesQuery) {
  if (!before) return {};
  const endedAt = new Date(before);
  if (!beforeId) return { endedAt: { $lt: endedAt } };
  return { $or: [{ endedAt: { $lt: endedAt } }, { endedAt, id: { $lt: beforeId } }] };
}

// The user's Activities newest first by end time (ties broken by id), after the cursor when given
export async function findActivities(clerkUserId: string, query: ActivitiesQuery): Promise<Activity[]> {
  const docs = await activities
    .find({ clerkUserId, ...afterCursor(query) })
    .sort({ endedAt: -1, id: -1 })
    .limit(query.limit)
    .toArray();
  return docs.map(toActivity);
}

// The user's Activities that ended at or after this moment, oldest first: for the Fatigue, the Rest Day and the
// summaries that read a window of them (#248 on)
export async function findActivitiesSince(clerkUserId: string, since: Date): Promise<Activity[]> {
  const docs = await activities
    .find({ clerkUserId, endedAt: { $gte: since } })
    .sort({ endedAt: 1, id: 1 })
    .toArray();
  return docs.map(toActivity);
}

// Every one of the user's Activities, oldest first: for the Training Load and the Week Summary's Conditioning Minutes
export const findAllActivities = (clerkUserId: string) => findActivitiesSince(clerkUserId, new Date(0));

// The user's Activities on these local dates, whenever they ended: for the days' calorie targets (#250)
export async function findActivitiesOn(clerkUserId: string, dates: readonly string[]): Promise<Activity[]> {
  const docs = await activities.find({ clerkUserId, date: { $in: [...dates] } }).toArray();
  return docs.map(toActivity);
}

// Deletes the user's Activity; false when it isn't theirs or doesn't exist. No marker is kept (ADR 0001)
export async function deleteActivity(clerkUserId: string, id: string) {
  const { deletedCount } = await activities.deleteOne({ clerkUserId, id });
  return deletedCount === 1;
}

// Convert a database document into the shape the app expects
function toActivity({ id, type, name, minutes, effort, date, endedAt, loggedAt }: WithId<ActivityDoc>): Activity {
  return Activity.parse({
    id,
    type,
    ...(name !== undefined && { name }),
    minutes,
    effort,
    date,
    endedAt: endedAt.toISOString(),
    loggedAt: loggedAt.toISOString(),
  });
}
