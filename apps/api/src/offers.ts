import type { OfferAnswer, WeekOffer } from "@fit/shared";
import { db } from "./db";
import { isDuplicateKey } from "./duplicate-key";

// The shape of an offer document in MongoDB: an offer a Week Summary made, kept once the user answers it, one per user
// and Week Summary week (spec #226). Unanswered offers are worked out live with the rest of the Week Summary, so only
// answered ones are stored: they're what the 3-week wait after an answer, and "not shown again", are read back from
export type OfferDoc = Omit<WeekOffer, "answer"> & {
  clerkUserId: string;
  monday: string;
  answer: OfferAnswer;
  answeredAt: Date;
};

const offers = db.collection<OfferDoc>("offers");

export async function ensureOfferIndexes() {
  // An offer is answered once
  await offers.createIndex({ clerkUserId: 1, monday: 1 }, { unique: true });
}

// The user's answered offers, latest week first
export const findAnsweredOffers = (clerkUserId: string) => offers.find({ clerkUserId }).sort({ monday: -1 }).toArray();

// Keeps the user's answer to the week's offer: false when that week's offer was already answered
export async function keepAnswer(
  clerkUserId: string,
  monday: string,
  offer: Omit<WeekOffer, "answer">,
  answer: OfferAnswer,
): Promise<boolean> {
  try {
    await offers.insertOne({ ...offer, clerkUserId, monday, answer, answeredAt: new Date() });
    return true;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

// The offer as the Week Summary shows it, without what's only stored
export const weekOfferOf = ({ kind, line, kcalPercent, kcal, answer }: OfferDoc): WeekOffer => ({
  kind,
  line,
  ...(kcalPercent && { kcalPercent }),
  ...(kcal !== undefined && { kcal }),
  answer,
});
