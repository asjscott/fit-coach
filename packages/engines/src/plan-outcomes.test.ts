import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Goal, Muscle } from "@fit/shared";
import { addCredits, creditsPerSet, exerciseBySlug, repRange, weeklyBudget, type MuscleCredits } from "./index";

type Simulation = typeof import("../scripts/simulate-weeks");
type Run = import("../scripts/simulate-weeks").Run;

const GOAL_NAMES = ["build_muscle", "recomp", "lose_fat", "athletic"] as const;
const LENGTHS = ["short", "standard", "long"] as const;
const fullGym = { lifter: "intermediate", profile: "Full gym" } as const;

// Each test simulates weeks of planning, up to every profile and lifter: about 2 seconds alone, past the default 5 when
// `pnpm test` runs every package at once
vi.setConfig({ testTimeout: 30_000 });

// What a user sees over a month, so a change to the score or tables that loses them fails here. Each passes whatever
// order the library is in, so a tie can't quietly decide one
describe.each([
  ["the library's order", false],
  ["the library reversed", true],
])("plan outcomes, with %s", (_, reversed) => {
  let simulate: Simulation["simulate"];
  let weekCredits: Simulation["weekCredits"];
  let EVERY_PROFILE: Simulation["EVERY_PROFILE"];
  let LIFTERS: Simulation["LIFTERS"];

  beforeAll(async () => {
    vi.resetModules();
    if (reversed) {
      vi.doMock("./data/exercises", async (original) => {
        const library = await original<typeof import("./data/exercises")>();
        return { ...library, EXERCISES: [...library.EXERCISES].reverse() };
      });
    } else vi.doUnmock("./data/exercises");
    ({ simulate, weekCredits, EVERY_PROFILE, LIFTERS } = await import("../scripts/simulate-weeks"));
  });

  // Average over the weeks after the first, once a week's Exercises carry on from the last
  const planned = (run: Run) => simulate(run).slice(1);
  const setsPerWeek = (run: Run, slug: string) => {
    const weeks = planned(run);
    const picks = weeks.flat().flatMap(({ exercises }) => exercises);
    const sets = picks.filter((pick) => pick.slug === slug).reduce((total, pick) => total + pick.sets, 0);
    return sets / weeks.length;
  };

  // Story 25: a user with a gym gets real barbell work. build_muscle's is a required pick, as since calves joined its
  // budget (#101) the one-sided squats, which credit them, outscore back squat
  it.each([
    { goal: "recomp", days: 4, length: "standard" },
    { goal: "athletic", days: 4, length: "long" },
    { goal: "athletic", days: 4, length: "standard" },
    { goal: "build_muscle", days: 4, length: "standard" },
    { goal: "build_muscle", days: 6, length: "standard" },
  ] as const)("$goal at $days days $length has back squat on a Full gym", (run) => {
    expect(setsPerWeek({ ...fullGym, ...run }, "back-squat")).toBeGreaterThanOrEqual(3);
  });

  it.each([
    { goal: "build_muscle", days: 4, length: "standard" },
    { goal: "recomp", days: 4, length: "standard" },
    { goal: "athletic", days: 4, length: "standard" },
  ] as const)("$goal at $days days $length has barbell bench on a Full gym", (run) => {
    expect(setsPerWeek({ ...fullGym, ...run }, "barbell-bench-press")).toBeGreaterThanOrEqual(3);
  });

  // Story 13 (#105): with the switch on, an athletic week has 2 Workouts with 2 jumps of 3 Sets each, placed first
  it.each([2, 3, 4, 6])("athletic at %i days with jumps on has 2 jump Workouts a week, jumps first", (days) => {
    const jumps = new Set([
      "pogo-hop",
      "squat-jump",
      "countermovement-jump",
      "box-jump",
      "broad-jump",
      "lateral-bound",
    ]);
    for (const week of planned({ ...fullGym, goal: "athletic", days, length: "standard", jumps: true })) {
      const withJumps = week.filter(({ exercises }) => exercises.some(({ slug }) => jumps.has(slug)));
      expect(withJumps).toHaveLength(2);
      for (const { exercises } of withJumps) {
        expect(exercises.slice(0, 2).map(({ slug, sets }) => [jumps.has(slug), sets])).toEqual([
          [true, 3],
          [true, 3],
        ]);
        expect(exercises.slice(2).some(({ slug }) => jumps.has(slug))).toBe(false);
      }
    }
  });

  // The lowest credited Sets any budgeted Muscle gets in a week
  const lowestMuscle = (run: Run) =>
    Math.min(
      ...planned(run).flatMap((week) => {
        const credits = week
          .flatMap(({ exercises }) => exercises)
          .reduce<MuscleCredits>(
            (total, { slug, sets }) => addCredits(total, creditsPerSet(exerciseBySlug(slug)!), sets),
            {},
          );
        return (Object.keys(weeklyBudget(run.goal, run.days)) as Muscle[]).map((muscle) => credits[muscle] ?? 0);
      }),
    );

  // Story 23: a short week still covers every budgeted Muscle, as far as the 4-Set floor. These three can't, an
  // accepted limit of spec #77: the plan is always built Long, so at Short big barbell lifts leave no time. Athletic's
  // weekly back squat (#100) takes one of its two Short Workouts' time, leaving side delts at 2, and 1.5 once calves
  // joined its budget (#101). build_muscle's weekly back squat, required since spec #119's review, does the same: calves
  // at 1.5, side delts at 2
  const belowFloor = { build_muscle: 1.5, recomp: 2, lose_fat: 4, athletic: 1.5 };

  it.each(GOAL_NAMES)("%s at 2 days Short stays where the floor's limit says", (goal) => {
    expect(lowestMuscle({ ...fullGym, goal, days: 2, length: "short" })).toBeGreaterThanOrEqual(belowFloor[goal]);
  });

  // Story 12: with a calf raise in the library, calves reach their min of 4 wherever the week reaches the floor
  const lowestCalves = (run: Run) =>
    Math.min(
      ...planned(run).map((week) =>
        week
          .flatMap(({ exercises }) => exercises)
          .reduce((total, { slug, sets }) => total + (creditsPerSet(exerciseBySlug(slug)!).calves ?? 0) * sets, 0),
      ),
    );

  it.each(["build_muscle", "athletic"] as const)("%s reaches calves' min on every week but 2 days Short", (goal) => {
    for (const days of [2, 3, 4, 5, 6]) {
      for (const length of ["short", "standard", "long"] as const) {
        if (days === 2 && length === "short") continue;
        expect(lowestCalves({ ...fullGym, goal, days, length }), `${days} days ${length}`).toBeGreaterThanOrEqual(4);
      }
    }
  });

  // Story 14: the 130% cap, through primary credit alone. Every day and Length on a Full gym, and the busiest weeks on
  // each profile for each lifter, Bodyweight only included
  const capRuns = (goal: Goal): Run[] => [
    ...[2, 3, 4, 5, 6].flatMap((days) => LENGTHS.map((length) => ({ ...fullGym, goal, days, length }))),
    ...(Object.keys(EVERY_PROFILE) as Run["profile"][]).flatMap((profile) =>
      (Object.keys(LIFTERS) as Run["lifter"][]).flatMap((lifter) =>
        [4, 6].map((days) => ({ goal, days, length: "long" as const, lifter, profile })),
      ),
    ),
  ];

  it.each(GOAL_NAMES)("%s plans no Muscle over the cap through its primary credit", (goal) => {
    for (const run of capRuns(goal)) {
      const budget = weeklyBudget(goal, run.days);
      for (const week of simulate(run)) {
        const primary = weekCredits(week, "primary");
        for (const [muscle, budgeted] of Object.entries(budget) as [Muscle, number][]) {
          const label = `${run.profile}, ${run.lifter}, ${run.days} days ${run.length}: ${muscle}`;
          expect(primary[muscle] ?? 0, label).toBeLessThanOrEqual(budgeted * 1.3);
        }
      }
    }
  });

  // Stories 29, 30: the simulated lifter reaches every target, so each weighted Exercise's Working Level moves up from
  // one Workout to the next: over four weeks its target is heavier, or the same load for more reps. Not a carry, which
  // has no target reps and moves only when a different load is logged (story 63)
  const weightedTargets = (run: Run) => {
    const targets = new Map<string, { kg: number; reps: number }[]>();
    for (const { exercises } of simulate(run).flat()) {
      for (const { slug, target } of exercises) {
        if (target.unit !== "kg" || !repRange(exerciseBySlug(slug)!, "kg")) continue;
        targets.set(slug, [...(targets.get(slug) ?? []), { kg: target.kg, reps: target.reps }]);
      }
    }
    return targets;
  };

  it.each(GOAL_NAMES)("%s moves its loads and target reps up over four weeks on a Full gym", (goal) => {
    const targets = weightedTargets({ ...fullGym, goal, days: 4, length: "standard" });
    const moved = [...targets].filter(([, planned]) => planned.length > 1);
    expect(moved.length).toBeGreaterThanOrEqual(3);
    for (const [slug, planned] of moved) {
      const first = planned[0]!;
      const last = planned.at(-1)!;
      const heavier = last.kg > first.kg || (last.kg === first.kg && last.reps > first.reps);
      expect(heavier, `${slug}: ${JSON.stringify(planned)}`).toBe(true);
    }
    // At least one load goes up a Load Step, not just the reps
    expect([...targets.values()].some((planned) => planned.at(-1)!.kg > planned[0]!.kg)).toBe(true);
  });

  // One area doesn't take the Workout: at most 2 Exercises share a primary Muscle, but to reach a Muscle's floor or
  // min, or as a last resort. Over half the Workouts had 3 or more before
  const crowded = ({ exercises }: { exercises: readonly { slug: string }[] }) => {
    const count = new Map<Muscle, number>();
    for (const { slug } of exercises) {
      for (const muscle of exerciseBySlug(slug)!.muscles.primary) count.set(muscle, (count.get(muscle) ?? 0) + 1);
    }
    return [...count.values()].some((exercises) => exercises > 2);
  };

  it("plans no Workout with 3 Exercises for one primary Muscle at 3 days on a Full gym", () => {
    for (const goal of GOAL_NAMES) {
      for (const length of LENGTHS) {
        const workouts = planned({ ...fullGym, goal, days: 3, length }).flat();
        expect(workouts.filter(crowded), `${goal} ${length}`).toEqual([]);
      }
    }
  });

  it.each(["Full gym", "Full home gym"] as const)(
    "plans fewer than 1 Workout in 10 with 3 Exercises for one primary Muscle on a %s",
    (profile) => {
      const workouts = GOAL_NAMES.flatMap((goal) =>
        [2, 3, 4, 5, 6].flatMap((days) =>
          LENGTHS.flatMap((length) => planned({ lifter: "intermediate", profile, goal, days, length }).flat()),
        ),
      );
      expect(workouts.filter(crowded).length / workouts.length).toBeLessThan(0.1);
    },
  );

  it.each(GOAL_NAMES)("%s reaches the floor on every other week", (goal) => {
    for (const days of [2, 3, 4, 5, 6]) {
      for (const length of ["short", "standard", "long"] as const) {
        if (days === 2 && length === "short") continue;
        expect(lowestMuscle({ ...fullGym, goal, days, length }), `${days} days ${length}`).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
