import type { Activity, ActivityProposal, Day, Food, FoodProposal } from "@fit/shared";
import { describe, expect, it, vi } from "vitest";
import type { FoodSources } from "../food-sources";
import { useRouteTestApi } from "../test/route-test-api";

// Per 100 g: 143 kcal, 12.6 g protein; a large egg is 50 g
const egg: Food = {
  source: "coach",
  id: "egg-boiled",
  name: "Egg, boiled",
  per100g: { kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5, fibreG: 0 },
  servings: [{ label: "1 large egg", grams: 50 }],
};

// Per 100 g: 290 kcal, 9 g protein, 7 g fibre
const toast: Food = {
  source: "coach",
  id: "toast-whole-wheat",
  name: "Toast, whole-wheat",
  per100g: { kcal: 290, proteinG: 9, carbsG: 50, fatG: 4, fibreG: 7 },
  servings: [],
};

// The calendar day before a local date
const dayBefore = (date: string) => {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
};

// Never reaches Gemini: "yesterday I had two eggs and toast" is two foods at breakfast the day before, "a slice of toast
// for lunch" is one at today's lunch, "eggs and toast, ran 10k yesterday after work" is a breakfast and a run with its
// minutes and Effort guessed, "football this morning, 90 minutes, hard" is an Activity alone, and "outage" fails as
// Gemini being down would. Its parse can be taken away, as it is without a Gemini key
const parses = new Map<string, (today: string) => { proposals: FoodProposal[]; activities: ActivityProposal[] }>([
  [
    "yesterday I had two eggs and toast",
    (today) => ({
      proposals: [
        { date: dayBefore(today), meal: "breakfast", food: egg, portion: { serving: "1 large egg", count: 2 } },
        { date: dayBefore(today), meal: "breakfast", food: toast, portion: { grams: 60 } },
      ],
      activities: [],
    }),
  ],
  [
    "a slice of toast for lunch",
    (today) => ({ proposals: [{ date: today, meal: "lunch", food: toast, portion: { grams: 30 } }], activities: [] }),
  ],
  [
    "eggs and toast, ran 10k yesterday after work",
    (today) => ({
      proposals: [{ date: today, meal: "breakfast", food: toast, portion: { grams: 60 } }],
      activities: [
        {
          type: "run",
          minutes: 55,
          effort: "moderate",
          date: dayBefore(today),
          endTime: "18:00",
          guessed: ["minutes", "effort"],
        },
      ],
    }),
  ],
  [
    "football this morning, 90 minutes, hard",
    (today) => ({
      proposals: [],
      activities: [
        { type: "sport", name: "Football", minutes: 90, effort: "hard", date: today, endTime: "08:00", guessed: [] },
      ],
    }),
  ],
]);
const foodSources: FoodSources = {
  search: async () => ({ generic: [], branded: [] }),
  byBarcode: async () => null,
  async parse(text, today) {
    if (text === "outage") throw new Error("Gemini answered 503");
    return parses.get(text)?.(today) ?? { proposals: [], activities: [] };
  },
};
const parse = foodSources.parse;

const api = useRouteTestApi({ foodSources });

const todayUtc = () => new Date().toISOString().slice(0, 10);

type TestUser = Awaited<ReturnType<typeof api.signIn>>;
const dayOf = async (user: TestUser, date: string) => (await user.get(`/days/${date}`)).body as Day;
const entriesOf = (day: Day) => day.meals.flatMap((m) => m.entries);

describe("Tell the coach", () => {
  // Spec #158 stories 80 and 81: a sentence becomes dated proposals, and nothing is logged until they're confirmed
  it("turns a sentence into dated proposals without logging anything", async () => {
    const user = await api.signIn();
    const today = todayUtc();

    const { statusCode, body } = await user.post("/tell-the-coach", {
      text: "yesterday I had two eggs and toast",
      today,
    });

    expect(statusCode).toBe(200);
    expect(body).toEqual({
      proposals: [
        { date: dayBefore(today), meal: "breakfast", food: egg, portion: { serving: "1 large egg", count: 2 } },
        { date: dayBefore(today), meal: "breakfast", food: toast, portion: { grams: 60 } },
      ],
      activities: [],
    });
    expect(entriesOf(await dayOf(user, dayBefore(today)))).toEqual([]);
    expect(entriesOf(await dayOf(user, today))).toEqual([]);
  });

  // Confirming logs each proposal through the ordinary Food Entry add route, to its own day and meal
  it("logs confirmed proposals to their days and meals", async () => {
    const user = await api.signIn();
    const today = todayUtc();
    const yesterday = (
      (await user.post("/tell-the-coach", { text: "yesterday I had two eggs and toast", today })).body as {
        proposals: FoodProposal[];
      }
    ).proposals;
    const lunch = (
      (await user.post("/tell-the-coach", { text: "a slice of toast for lunch", today })).body as {
        proposals: FoodProposal[];
      }
    ).proposals;

    for (const { date, meal, food, portion } of [...yesterday, ...lunch]) {
      expect((await user.post(`/days/${date}/food-entries`, { meal, food, portion })).statusCode).toBe(201);
    }

    const before = await dayOf(user, dayBefore(today));
    // Two large eggs (100 g) and 60 g of toast
    expect(before.meals.find((m) => m.meal === "breakfast")!.entries).toMatchObject([
      { food: egg, portion: { grams: 100, serving: { label: "1 large egg", count: 2 } }, nutrients: { kcal: 143 } },
      { food: toast, portion: { grams: 60 }, nutrients: { kcal: 174 } },
    ]);
    expect(before.totals.kcal).toBe(317);
    const now = await dayOf(user, today);
    expect(now.meals.find((m) => m.meal === "lunch")!.entries).toMatchObject([{ food: toast, portion: { grams: 30 } }]);
    expect(entriesOf(now)).toHaveLength(1);
  });

  // Spec #246 stories 13 to 15: one message gives food and Activities together, a guessed duration and Effort marked,
  // and nothing is saved until the phone confirms each
  it("proposes Activities beside the foods, marking what it guessed, without logging anything", async () => {
    const user = await api.signIn();
    const today = todayUtc();

    const { statusCode, body } = await user.post("/tell-the-coach", {
      text: "eggs and toast, ran 10k yesterday after work",
      today,
    });

    expect(statusCode).toBe(200);
    expect(body).toEqual({
      proposals: [{ date: today, meal: "breakfast", food: toast, portion: { grams: 60 } }],
      activities: [
        {
          type: "run",
          minutes: 55,
          effort: "moderate",
          date: dayBefore(today),
          endTime: "18:00",
          guessed: ["minutes", "effort"],
        },
      ],
    });
    expect((await user.get("/activities")).body).toEqual([]);
    expect(entriesOf(await dayOf(user, today))).toEqual([]);
  });

  // An Activity alone, with nothing guessed. Confirming posts it to /activities as one logged by hand (story 17)
  it("proposes an Activity alone, which logs through /activities once confirmed", async () => {
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-24T20:30:00Z"));
    try {
      const user = await api.signIn();
      const today = todayUtc();
      const { body } = await user.post("/tell-the-coach", { text: "football this morning, 90 minutes, hard", today });
      const { proposals, activities } = body as { proposals: FoodProposal[]; activities: ActivityProposal[] };
      expect(proposals).toEqual([]);
      expect(activities).toEqual([
        { type: "sport", name: "Football", minutes: 90, effort: "hard", date: today, endTime: "08:00", guessed: [] },
      ]);

      // The test user is on UTC, so 8 am is 08:00Z
      const { type, name, minutes, effort, date, endTime } = activities[0]!;
      const activity: Activity = {
        id: "3b241101-e2bb-4255-8caf-4136c566a962",
        type,
        name,
        minutes,
        effort,
        date,
        endedAt: `${date}T${endTime}:00.000Z`,
        loggedAt: new Date().toISOString(),
      };
      expect((await user.post("/activities", activity)).statusCode).toBe(201);
      expect((await user.get("/activities")).body).toMatchObject([
        { type: "sport", name: "Football", minutes: 90, effort: "hard", date: "2026-11-24" },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers no proposals for words with no food in them", async () => {
    const user = await api.signIn();
    const { statusCode, body } = await user.post("/tell-the-coach", { text: "hello there", today: todayUtc() });
    expect(statusCode).toBe(200);
    expect(body).toEqual({ proposals: [], activities: [] });
  });

  it("refuses a today that isn't one the user can log for, and empty words", async () => {
    const user = await api.signIn();
    expect(
      (await user.post("/tell-the-coach", { text: "a slice of toast for lunch", today: "2020-01-01" })).statusCode,
    ).toBe(400);
    expect((await user.post("/tell-the-coach", { text: "  ", today: todayUtc() })).statusCode).toBe(400);
  });

  it("answers 502 when the parser can't be reached", async () => {
    const user = await api.signIn();
    const { statusCode } = await user.post("/tell-the-coach", { text: "outage", today: todayUtc() });
    expect(statusCode).toBe(502);
  });

  // Story 83 and "Keys": without a Gemini key the phone learns the box is unavailable, and parsing is refused
  it("says whether it's available, and is unavailable without a parser", async () => {
    const user = await api.signIn();
    expect((await user.get("/tell-the-coach")).body).toEqual({ available: true });

    foodSources.parse = undefined;
    try {
      expect((await user.get("/tell-the-coach")).body).toEqual({ available: false });
      const refused = await user.post("/tell-the-coach", { text: "a slice of toast for lunch", today: todayUtc() });
      expect(refused.statusCode).toBe(503);
    } finally {
      foodSources.parse = parse;
    }
  });
});
