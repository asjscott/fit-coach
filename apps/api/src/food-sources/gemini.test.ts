import { afterEach, describe, expect, it, vi } from "vitest";
import eggsAndToast from "./fixtures/gemini-parse-eggs-toast.json";
import eggsToastAndRun from "./fixtures/gemini-parse-eggs-toast-run.json";
import { geminiParse, geminiProposals } from "./gemini";
import { realFoodSources } from "./index";

// A generateContent answer whose text is the JSON the response schema asks for
const answer = (text: string) => ({ candidates: [{ content: { parts: [{ text }], role: "model" }, index: 0 }] });

describe("geminiProposals", () => {
  // "yesterday I had two eggs and toast", saved in Gemini's generateContent shape (spec #158, "Mapping tests")
  it("maps a parse into dated proposals in the one food shape", () => {
    expect(geminiProposals(eggsAndToast, "2026-11-18").proposals).toEqual([
      {
        date: "2026-11-17",
        meal: "breakfast",
        food: {
          source: "coach",
          id: "egg-boiled",
          name: "Egg, boiled",
          per100g: { kcal: 155, proteinG: 12.6, carbsG: 1.1, fatG: 10.6, fibreG: 0 },
          servings: [{ label: "1 large egg", grams: 50 }],
        },
        portion: { serving: "1 large egg", count: 2 },
      },
      {
        date: "2026-11-17",
        meal: "breakfast",
        // No fibre given counts as 0 g
        food: {
          source: "coach",
          id: "toast-white-bread",
          name: "Toast, white bread",
          per100g: { kcal: 293, proteinG: 9, carbsG: 54.4, fatG: 4, fibreG: 0 },
          servings: [],
        },
        portion: { grams: 60 },
      },
    ]);
  });

  // "eggs and toast, ran 10k yesterday after work" (spec #246): the breakfast, and the run with its minutes and Effort
  // guessed, ending at 6 pm the day before
  it("maps food and Activities from one parse, marking what was guessed", () => {
    const { proposals, activities } = geminiProposals(eggsToastAndRun, "2026-11-18");

    expect(proposals.map(({ date, meal, food, portion }) => [date, meal, food.name, portion])).toEqual([
      ["2026-11-18", "breakfast", "Egg, scrambled", { serving: "1 large egg", count: 2 }],
      ["2026-11-18", "breakfast", "Toast, white bread", { serving: "1 slice", count: 1 }],
    ]);
    expect(activities).toEqual([
      {
        type: "run",
        minutes: 55,
        effort: "moderate",
        date: "2026-11-17",
        endTime: "18:00",
        guessed: ["minutes", "effort"],
      },
    ]);
  });

  it("names only a sport or other, keeps an Activity it can log, and leaves out one it can't", () => {
    const activity = (fields: object) => ({
      type: "ride",
      name: null,
      minutes: 45,
      minutesGuessed: false,
      effort: "hard",
      effortGuessed: false,
      day: "today",
      endTime: null,
      ...fields,
    });
    const { activities } = geminiProposals(
      answer(
        JSON.stringify({
          foods: [],
          activities: [
            activity({ name: "Evening ride" }),
            activity({ type: "sport", name: "Football", minutes: 89.6, endTime: "7pm" }),
            activity({ type: "other", name: "", effort: "moderate", effortGuessed: true }),
            activity({ minutes: 900, minutesGuessed: true }),
            activity({ type: "walk" }),
            activity({ minutes: 0 }),
            activity({ effort: "brutal" }),
          ],
        }),
      ),
      "2026-11-18",
    );

    expect(activities).toEqual([
      { type: "ride", minutes: 45, effort: "hard", date: "2026-11-18", guessed: [] },
      // An end time that isn't hh:mm is left for the phone to default
      { type: "sport", name: "Football", minutes: 90, effort: "hard", date: "2026-11-18", guessed: [] },
      // Unnamed, the confirm screen asks for its name
      { type: "other", minutes: 45, effort: "moderate", date: "2026-11-18", guessed: ["effort"] },
      // At most 10 hours
      { type: "ride", minutes: 600, effort: "hard", date: "2026-11-18", guessed: ["minutes"] },
    ]);
  });

  it("dates today's foods today, and yesterday's across a month", () => {
    const food = (day: string) => ({
      name: "Apple",
      day,
      meal: "snacks",
      grams: 180,
      per100g: { kcal: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2, fibreG: 2.4 },
    });
    const proposals = geminiProposals(
      answer(JSON.stringify({ foods: [food("today"), food("yesterday")] })),
      "2026-12-01",
    ).proposals;
    expect(proposals.map((p) => p.date)).toEqual(["2026-12-01", "2026-11-30"]);
  });

  it("leaves out a food it can't log, and finds none in an empty or blocked answer", () => {
    const apple = { name: "Apple", day: "today", meal: "lunch", grams: 180, per100g: { kcal: 52 } };
    const noGrams = { ...apple, name: "Mystery", grams: 0 };
    const noKcal = { ...apple, name: "Water", per100g: {} };
    expect(
      geminiProposals(answer(JSON.stringify({ foods: [noGrams, apple, noKcal] })), "2026-11-18").proposals.map(
        (p) => p.food.name,
      ),
    ).toEqual(["Apple"]);
    const none = { proposals: [], activities: [] };
    expect(geminiProposals(answer('{"foods": []}'), "2026-11-18")).toEqual(none);
    expect(geminiProposals({ promptFeedback: { blockReason: "SAFETY" } }, "2026-11-18")).toEqual(none);
    expect(geminiProposals(answer("not json"), "2026-11-18")).toEqual(none);
  });
});

describe("geminiParse", () => {
  afterEach(() => vi.unstubAllGlobals());

  // A fetch that answers with `body` and `status`, and remembers the request
  const stubFetch = (body: unknown, status = 200) => {
    const fetchStub = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchStub);
    return fetchStub;
  };
  const requestOf = (fetchStub: ReturnType<typeof stubFetch>) => {
    const [url, init] = fetchStub.mock.calls[0] as unknown as [string, RequestInit];
    return { url, body: JSON.parse(init.body as string) };
  };

  // gemini-2.5-flash is closed to new keys (404 "no longer available to new users"), and on the free tier the latest
  // Flash took over two minutes to answer while Flash-Lite answered in under 2 s, so the default follows the latest
  // Flash-Lite, with thinking kept low (its lowest level)
  it("asks the latest Flash-Lite model, thinking low, for the JSON food list", async () => {
    const fetchStub = stubFetch(eggsAndToast);
    expect((await geminiParse("key", "two eggs", "2026-11-18")).proposals).toHaveLength(2);
    const { url, body } = requestOf(fetchStub);
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent",
    );
    expect(body.generationConfig).toMatchObject({
      responseMimeType: "application/json",
      temperature: 0,
      thinkingConfig: { thinkingLevel: "low" },
    });
  });

  // Spec #246: one call for both, with the end time read from the words and what was guessed marked
  it("asks for food and Activities together, with each Activity's end time and guesses", async () => {
    const fetchStub = stubFetch(eggsToastAndRun);
    const { activities } = await geminiParse("key", "eggs and toast, ran 10k yesterday after work", "2026-11-18");
    expect(activities).toHaveLength(1);
    const { responseSchema } = requestOf(fetchStub).body.generationConfig;
    expect(responseSchema.required).toEqual(["foods", "activities"]);
    expect(responseSchema.properties.activities.items.properties).toEqual(
      expect.objectContaining({
        endTime: expect.anything(),
        minutesGuessed: expect.anything(),
        effortGuessed: expect.anything(),
      }),
    );
  });

  it("asks GEMINI_MODEL's model when one is set", async () => {
    const fetchStub = stubFetch(eggsAndToast);
    await geminiParse("key", "two eggs", "2026-11-18", "gemini-3.8-flash");
    expect(requestOf(fetchStub).url).toContain("/models/gemini-3.8-flash:generateContent");
  });

  // The free tier answers 503 "experiencing high demand" in short spikes, so one busy answer is asked again
  it("asks once more when Gemini is busy", async () => {
    const busy = new Response(JSON.stringify({ error: { code: 503, message: "high demand" } }), { status: 503 });
    const fetchStub = vi
      .fn()
      .mockResolvedValueOnce(busy)
      .mockResolvedValueOnce(new Response(JSON.stringify(eggsAndToast)));
    vi.stubGlobal("fetch", fetchStub);
    expect((await geminiParse("key", "two eggs", "2026-11-18")).proposals).toHaveLength(2);
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });

  // So the API's log says why, not just the status
  it("throws with Gemini's own message when it refuses", async () => {
    stubFetch({ error: { code: 404, message: "This model is no longer available to new users." } }, 404);
    await expect(geminiParse("key", "two eggs", "2026-11-18")).rejects.toThrow(
      "Gemini answered 404: This model is no longer available to new users.",
    );
  });
});

describe("realFoodSources", () => {
  // Without a Gemini key there's no parser, so the box is hidden
  it("has a parser only with a Gemini key", () => {
    expect(realFoodSources({}).parse).toBeUndefined();
    expect(realFoodSources({ geminiApiKey: "key" }).parse).toBeTypeOf("function");
  });
});
