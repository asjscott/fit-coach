import { ObjectId, type WithId } from "mongodb";
import { type GoalChange, usualWorkoutLength, withDefaultLoads } from "@fit/engines";
import {
  BodyProfile,
  EquipmentProfile,
  type EquipmentProfileInput,
  type InjuryTag,
  type TargetsStart,
  OnboardingProfile,
  User,
  UserProfile,
  type UserUpdate,
  type WeightUnit,
  type WorkoutLength,
  DEFAULT_WEIGHT_UNIT,
} from "@fit/shared";
import type { z } from "zod";
import { db } from "./db";
import type { WeighInSummary } from "./weigh-ins";

// The shape of a user document in MongoDB
type UserDoc = {
  clerkUserId: string;
  createdAt: Date;
  profile: Partial<UserProfile>;
  onboardedAt: Date | null;
  equipmentProfiles: EquipmentProfile[];
  // Absent until the phone first sends it
  timeZone?: string;
  // The unit loads show in; absent until the user chooses, which means DEFAULT_WEIGHT_UNIT. Loads are stored in kg
  unit?: WeightUnit;
  // Each change of a Goal already set, oldest first, so a past Week Summary is judged against the Goal it had then
  // (ADR 0011); absent until the first
  goalChanges?: GoalChange[];
};

export const users = db.collection<UserDoc>("users");

export async function ensureUserIndexes() {
  await users.createIndex({ clerkUserId: 1 }, { unique: true });
}

// profile.sex was renamed to profile.gender; safe to run repeatedly
export async function migrateUsers() {
  const legacy = db.collection("users");
  await legacy.updateMany({ "profile.sex": { $exists: true } }, { $rename: { "profile.sex": "profile.gender" } });
}

// The unit the user chose, or DEFAULT_WEIGHT_UNIT before they have
export const unitOf = (user: Pick<UserDoc, "unit">) => user.unit ?? DEFAULT_WEIGHT_UNIT;

export function findUser(clerkUserId: string) {
  return users.findOne({ clerkUserId });
}

// The stored Equipment Profiles, with a cable or machine the user hasn't set a step for stepping by the default in
// their unit (#127). The default isn't stored, so it follows a change of unit until the user saves a step
export const equipmentProfilesOf = (user: Pick<UserDoc, "equipmentProfiles" | "unit">) =>
  (user.equipmentProfiles ?? []).map((profile) => withDefaultLoads(profile, unitOf(user)));

// What logging and planning need from a user. Onboarding requires weight and gender, and they can't be removed after
export type OnboardedUser = {
  bodyProfile: BodyProfile;
  equipmentProfiles: EquipmentProfile[];
  injuries: InjuryTag[];
  workoutLength: WorkoutLength;
  timeZone: string;
  unit: WeightUnit;
  // The "Include jumps" switch, off until the user turns it on (#105)
  includeJumps: boolean;
} & TrainingPlanProfile;

// What a Weekly Budget is set by. Onboarding requires these too
const TrainingPlanProfile = UserProfile.pick({ goal: true, daysPerWeek: true });
type TrainingPlanProfile = z.infer<typeof TrainingPlanProfile>;

// The user once onboarded, or null before. UTC stands in until the phone first sends its timezone
export async function findOnboardedUser(clerkUserId: string): Promise<OnboardedUser | null> {
  const user = await findUser(clerkUserId);
  if (!user?.onboardedAt) return null;
  return {
    bodyProfile: BodyProfile.parse(user.profile),
    ...TrainingPlanProfile.parse(user.profile),
    equipmentProfiles: equipmentProfilesOf(user),
    injuries: user.profile.injuries ?? [],
    includeJumps: user.profile.includeJumps ?? false,
    workoutLength: usualWorkoutLength(user.profile),
    timeZone: user.timeZone ?? "UTC",
    unit: unitOf(user),
  };
}

// Idempotent: returns the existing document if this Clerk user already has one
export async function createUser(clerkUserId: string) {
  const result = await users.findOneAndUpdate(
    { clerkUserId },
    { $setOnInsert: { clerkUserId, createdAt: new Date(), profile: {}, onboardedAt: null, equipmentProfiles: [] } },
    { upsert: true, returnDocument: "after", includeResultMetadata: true },
  );
  if (!result.value) throw new Error("Failed to create user");
  return { user: result.value, created: !result.lastErrorObject?.updatedExisting };
}

// The calorie step's fields (spec #226 stories 50 to 55): a Reset removes them all, and so does a change of Goal, which
// starts from its own percentage
const CALORIE_STEP_FIELDS = ["kcalPercent", "kcalPercentFrom", "kcalPercentBefore"] as const;

// The stored profile without these fields, as an aggregation expression
const profileWithout = (fields: readonly string[]) => ({
  $arrayToObject: {
    $filter: { input: { $objectToArray: "$profile" }, cond: { $not: [{ $in: ["$$this.k", fields] }] } },
  },
});

// Merges profile fields into the stored profile and sets the timezone and unit when given; null if the user doesn't
// exist. A fibre target of null is removed, so the stored profile never holds one, a kcalPercent of null removes
// the calorie step and a Goal Weight of null the Goal Weight. A Goal different from the stored one removes both, and a
// Goal Weight sent with it is kept; the change is recorded with the Goal it replaced
export async function updateUser(clerkUserId: string, { profile = {}, timeZone, unit }: UserUpdate) {
  const { kcalPercent, goalWeightKg, ...rest } = profile;
  const merged = { ...rest, ...(goalWeightKg != null && { goalWeightKg }) };
  const goalChanged = merged.goal ? { $ne: ["$profile.goal", { $literal: merged.goal }] } : false;
  const clearsStep = kcalPercent === null ? true : goalChanged;
  const clearsGoalWeight = goalWeightKg === null ? true : goalChanged;
  // $literal stops string values beginning with "$" being read as field paths
  const user = await users.findOneAndUpdate(
    { clerkUserId },
    [
      // Before the merge, which changes the Goal it compares with
      {
        $set: {
          goalChanges: {
            $cond: [
              { $and: [{ $ne: [{ $type: "$profile.goal" }, "missing"] }, goalChanged] },
              { $concatArrays: [{ $ifNull: ["$goalChanges", []] }, [{ at: new Date(), from: "$profile.goal" }]] },
              "$goalChanges",
            ],
          },
        },
      },
      { $set: { profile: { $cond: [clearsStep, profileWithout(CALORIE_STEP_FIELDS), "$profile"] } } },
      { $set: { profile: { $cond: [clearsGoalWeight, profileWithout(["goalWeightKg"]), "$profile"] } } },
      {
        $set: {
          profile: { $mergeObjects: ["$profile", { $literal: merged }] },
          ...(timeZone && { timeZone: { $literal: timeZone } }),
          ...(unit && { unit: { $literal: unit } }),
        },
      },
      ...(profile.fibreTargetG === null ? [{ $unset: "profile.fibreTargetG" }] : []),
    ],
    { returnDocument: "after" },
  );
  return user && markOnboardedIfComplete(user);
}

// Sets the calorie step the user accepted: the kcal's percentage of maintenance from a date, and the one the days
// before it keep (spec #226 story 52)
export async function setCalorieStep(
  clerkUserId: string,
  step: Required<Pick<UserProfile, (typeof CALORIE_STEP_FIELDS)[number]>>,
) {
  const fields = CALORIE_STEP_FIELDS.map((field) => [`profile.${field}`, step[field]]);
  await users.updateOne({ clerkUserId }, { $set: Object.fromEntries(fields) });
}

// Users created before equipment profiles existed have no array
const storedProfiles = { $ifNull: ["$equipmentProfiles", []] };

// Adds a profile with a server-generated id; null if the user doesn't exist.
// The first profile is always primary, and a new primary demotes the others
export async function createEquipmentProfile(clerkUserId: string, input: EquipmentProfileInput) {
  const isPrimary = { $or: [input.isPrimary, { $eq: [{ $size: storedProfiles }, 0] }] };
  const profile = { ...input, id: new ObjectId().toHexString() };

  const user = await users.findOneAndUpdate(
    { clerkUserId },
    [
      {
        $set: {
          equipmentProfiles: {
            $concatArrays: [
              {
                $map: {
                  input: storedProfiles,
                  as: "p",
                  in: { $mergeObjects: ["$$p", { isPrimary: input.isPrimary ? false : "$$p.isPrimary" }] },
                },
              },
              [{ $mergeObjects: [{ $literal: profile }, { isPrimary }] }],
            ],
          },
        },
      },
    ],
    { returnDocument: "after" },
  );
  return user && markOnboardedIfComplete(user);
}

// Replaces the profile with this id; null if the user or profile doesn't exist.
// Making it primary demotes the others; the primary can't be unset directly,
// only by making another profile primary
export async function updateEquipmentProfile(clerkUserId: string, id: string, input: EquipmentProfileInput) {
  const user = await users.findOneAndUpdate(
    { clerkUserId, "equipmentProfiles.id": id },
    [
      {
        $set: {
          equipmentProfiles: {
            $map: {
              input: "$equipmentProfiles",
              as: "p",
              in: {
                $cond: [
                  { $eq: ["$$p.id", { $literal: id }] },
                  {
                    $mergeObjects: [
                      { $literal: { ...input, id } },
                      { isPrimary: { $or: [input.isPrimary, "$$p.isPrimary"] } },
                    ],
                  },
                  { $mergeObjects: ["$$p", { isPrimary: input.isPrimary ? false : "$$p.isPrimary" }] },
                ],
              },
            },
          },
        },
      },
    ],
    { returnDocument: "after" },
  );
  return user && markOnboardedIfComplete(user);
}

// Stamp onboardedAt the first time the required profile fields are all valid
// and the user has at least one equipment profile
async function markOnboardedIfComplete(user: WithId<UserDoc>) {
  if (user.onboardedAt) return user;
  if (!OnboardingProfile.safeParse(user.profile).success || !user.equipmentProfiles?.length) return user;
  const updated = await users.findOneAndUpdate(
    { _id: user._id, onboardedAt: null },
    { $set: { onboardedAt: new Date() } },
    { returnDocument: "after" },
  );
  // null means another request stamped it first
  return updated ?? (await users.findOne({ _id: user._id })) ?? user;
}

// Convert a database document into the shape the app expects, with what its Weigh-ins say and where its Daily Targets
// start from
export function toUser(user: WithId<UserDoc>, read: WeighInSummary & { targetsStart?: TargetsStart }): User {
  return User.parse({
    ...read,
    id: user._id.toHexString(),
    profile: user.profile,
    onboardedAt: user.onboardedAt?.toISOString() ?? null,
    equipmentProfiles: equipmentProfilesOf(user),
    ...(user.timeZone && { timeZone: user.timeZone }),
    unit: unitOf(user),
  });
}
