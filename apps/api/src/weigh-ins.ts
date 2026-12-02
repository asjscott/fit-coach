import { kgChange, localDateOf, mondayOf, mondayOfDate, weeklyAverages } from "@fit/engines";
import type { TrendWeighIn, WeighIn } from "@fit/shared";
import { MongoServerError } from "mongodb";
import { db } from "./db";
import { ignoringDuplicateKey, upsertRacing } from "./duplicate-key";
import { users } from "./users";

// The shape of a Weigh-in document in MongoDB: one per user per day, keyed by its local date, with the Monday of its
// week in their timezone, and the Waist and Body Fat % entered with it, if any
type WeighInDoc = WeighIn & {
  clerkUserId: string;
  week: string;
  loggedAt: Date;
  waistCm?: number;
  bodyFatPercent?: number;
};

const weighIns = db.collection<WeighInDoc>("weighIns");

export async function ensureWeighInIndexes() {
  // Spec #226: one a day replaced one a week. The Weigh-ins kept under it have one date each, so they carry over as
  // they are
  try {
    await weighIns.dropIndex("clerkUserId_1_week_1");
  } catch (err) {
    // Already dropped, or a new database with no Weigh-ins yet
    const isGone =
      err instanceof MongoServerError && (err.codeName === "IndexNotFound" || err.codeName === "NamespaceNotFound");
    if (!isGone) throw err;
  }
  // At most one Weigh-in per user per day
  await weighIns.createIndex({ clerkUserId: 1, date: 1 }, { unique: true });
}

// What the user's record says about their Weigh-ins
export type WeighInSummary = { latestWeighIn: WeighIn | null; weighedInThisWeek: boolean };

export async function weighInSummary(clerkUserId: string, timeZone: string): Promise<WeighInSummary> {
  const latest = await latestWeighIn(clerkUserId);
  return {
    latestWeighIn: latest && { date: latest.date, kg: latest.kg },
    weighedInThisWeek: latest?.week === mondayOf(new Date(), timeZone),
  };
}

// The latest Weigh-in by date, whenever it was logged
const latestWeighIn = (clerkUserId: string) => weighIns.findOne({ clerkUserId }, { sort: { date: -1 } });

// The user's Weigh-ins, oldest first, with each one's week, and its Waist and Body Fat % where it has them
export const findWeighIns = (clerkUserId: string): Promise<TrendWeighIn[]> =>
  weighIns
    .find(
      { clerkUserId },
      { sort: { date: 1 }, projection: { _id: 0, date: 1, kg: 1, week: 1, waistCm: 1, bodyFatPercent: 1 } },
    )
    .toArray();

// What one Weigh-in measured: the weight, and the Waist in cm and Body Fat % when they were entered
export type WeighInMeasures = { kg: number; waistCm?: number; bodyFatPercent?: number };

// Stores the Weigh-in for the date, replacing any the day already has, a Waist or Body Fat % it had included, then
// keeps the profile's weight at the latest Weigh-in's by date, which is what the Assessment and the Daily Targets read
export async function keepWeighIn(clerkUserId: string, date: string, measures: WeighInMeasures) {
  const { kg, waistCm, bodyFatPercent } = measures;
  const unset = {
    ...(waistCm === undefined && { waistCm: "" as const }),
    ...(bodyFatPercent === undefined && { bodyFatPercent: "" as const }),
  };
  await upsertRacing(() =>
    weighIns.updateOne(
      { clerkUserId, date },
      {
        $set: {
          week: mondayOfDate(date),
          kg,
          loggedAt: new Date(),
          ...(waistCm !== undefined && { waistCm }),
          ...(bodyFatPercent !== undefined && { bodyFatPercent }),
        },
        ...(Object.keys(unset).length && { $unset: unset }),
      },
      { upsert: true },
    ),
  );
  const latest = await latestWeighIn(clerkUserId);
  if (latest) await users.updateOne({ clerkUserId }, { $set: { "profile.weightKg": latest.kg } });
}

// The weight a user onboarded with becomes their first Weigh-in, dated the day they onboarded. Does nothing once they
// have any Weigh-in, so it's safe to call after every change that may have onboarded them
export async function keepFirstWeighIn(user: {
  clerkUserId: string;
  onboardedAt: Date | null;
  profile: { weightKg?: number };
  timeZone?: string;
}) {
  const { clerkUserId, onboardedAt, profile } = user;
  const kg = profile.weightKg;
  if (!onboardedAt || kg == null) return;
  if (await weighIns.findOne({ clerkUserId })) return;
  const date = localDateOf(onboardedAt, user.timeZone ?? "UTC");
  // Another request may have kept it first
  await ignoringDuplicateKey(() =>
    weighIns.insertOne({ clerkUserId, week: mondayOfDate(date), date, kg, loggedAt: onboardedAt }),
  );
}

// One-off for users onboarded before Weigh-ins (#161): each one's stored weight becomes their first Weigh-in, in the
// week they onboarded. Safe to run repeatedly
export async function migrateWeighIns() {
  const onboarded = users.find({ onboardedAt: { $ne: null }, "profile.weightKg": { $exists: true } });
  for await (const user of onboarded) await keepFirstWeighIn(user);
}

// The average of the Weigh-ins in the week starting on this Monday, and its change since the average of the latest
// week with a Weigh-in before it, in kg; null without both
export async function weighInChange(clerkUserId: string, monday: string) {
  const upToThisWeek = await weighIns
    .find({ clerkUserId, week: { $lte: monday } }, { projection: { _id: 0, date: 1, kg: 1 } })
    .toArray();
  const weeks = weeklyAverages(upToThisWeek);
  const [before, thisWeek] = weeks.slice(-2);
  if (thisWeek?.week !== monday || !before) return null;
  return { kg: thisWeek.kg, changeKg: kgChange(thisWeek.kg, before.kg) };
}
