import type { Exercise } from "@fit/shared";

// The Warm-up Exercises (#240), for the warm-up at the start of a Workout only (warm-up.ts). Moving warm-up moves, timed,
// with no Pattern: they credit nothing, the planner never picks them, and nothing of the warm-up is logged. The muscles
// say what they warm up, for the Exercise's page

const warmUp = (exercise: Omit<Exercise, "recovery" | "ballistic" | "patterns" | "loadType" | "videoUrl" | "oneSet">) =>
  ({
    ...exercise,
    patterns: [],
    loadType: "timed",
    ballistic: false,
    recovery: false,
    warmUp: true,
    oneSet: false,
    videoUrl: null,
  }) satisfies Exercise;

export const WARM_UP: Exercise[] = [
  warmUp({
    slug: "leg-swings",
    name: "Leg swings",
    muscles: { primary: ["hamstrings", "glutes"], secondary: ["adductors", "quads"] },
    equipmentOptions: [[]],
    unilateral: true,
    secondsPerSet: 50,
    regression: null,
    progression: null,
    avoidWith: ["hip"],
    cues: ["Hold a wall for balance", "Swing forward and back, a little higher each time", "Keep your back straight"],
  }),
  warmUp({
    slug: "arm-circles",
    name: "Arm circles",
    muscles: { primary: ["front_delts", "side_delts"], secondary: ["rear_delts", "upper_back"] },
    equipmentOptions: [[]],
    unilateral: false,
    secondsPerSet: 40,
    regression: null,
    progression: null,
    avoidWith: ["shoulder"],
    cues: ["Arms out to the sides", "Small circles growing bigger", "Halfway through, circle the other way"],
  }),
  warmUp({
    slug: "warm-up-squats",
    name: "Bodyweight squats",
    muscles: { primary: ["quads", "glutes"], secondary: ["adductors", "calves"] },
    equipmentOptions: [[]],
    unilateral: false,
    secondsPerSet: 40,
    regression: null,
    progression: null,
    avoidWith: ["knee"],
    cues: ["Slow and easy, deeper each rep", "Knees out over your toes", "Stand tall at the top"],
  }),
  warmUp({
    slug: "hip-hinges",
    name: "Hip hinges",
    muscles: { primary: ["hamstrings", "glutes"], secondary: ["lower_back"] },
    equipmentOptions: [[]],
    unilateral: false,
    secondsPerSet: 40,
    regression: null,
    progression: null,
    avoidWith: ["lower_back"],
    cues: [
      "Hands on your hips, soft knees",
      "Push your hips back until the hamstrings stretch",
      "Squeeze your glutes to stand",
    ],
  }),
  warmUp({
    slug: "warm-up-band-pull-aparts",
    name: "Band pull-aparts",
    muscles: { primary: ["rear_delts", "upper_back"], secondary: ["traps"] },
    equipmentOptions: [["loop_bands"], ["tube_bands"], ["mini_bands"]],
    unilateral: false,
    secondsPerSet: 40,
    regression: null,
    progression: null,
    avoidWith: [],
    cues: ["Light band, arms straight at shoulder height", "Pull it apart to your chest", "Slow on the way back"],
  }),
];
