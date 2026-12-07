import type {
  Activity,
  BodyProfile,
  DatedCheckIn,
  EquipmentProfile,
  PlannedExercise,
  PlannedWorkout,
  Pr,
  PreviousSets,
  SetValues,
  UserProfile,
  Workout,
} from "@fit/shared";
import { describe, expect, it, vi } from "vitest";
import { EXERCISES } from "./data/exercises";
import { daysWorkout, equipmentChoices } from "./days-workout";
import { builtInEquipment, NO_EQUIPMENT } from "./equipment";
import { backHold, guidedPlace, holdLogged } from "./guided-flow";
import {
  createLogbook,
  finishTimes,
  LogbookError,
  type DeviceStorage,
  type Logbook,
  type PlannedWorkoutSource,
  type PreviousSetsSource,
} from "./logbook";
import { restAfterSet } from "./rest-timer";
import { mondayOf, weekLedger } from "./week-ledger";

const exercise = (slug: string) => {
  const found = EXERCISES.find((e) => e.slug === slug);
  if (!found) throw new Error(`No exercise with slug "${slug}"`);
  return found;
};

function memoryStorage(): DeviceStorage {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  };
}

// Records what reached the server
function fakeUploader() {
  const uploaded: Workout[] = [];
  const uploadedCheckIns: DatedCheckIn[] = [];
  const uploadedActivities: Activity[] = [];
  return {
    uploaded,
    upload: async (workout: Workout): Promise<Pr[] | void> => void uploaded.push(workout),
    uploadedCheckIns,
    uploadCheckIn: async (checkIn: DatedCheckIn) => void uploadedCheckIns.push(checkIn),
    uploadedActivities,
    uploadActivity: async (activity: Activity) => void uploadedActivities.push(activity),
  };
}

// The server's answer for each Exercise; Exercises not listed have none
function fakePreviousSets(bySlug: Record<string, PreviousSets> = {}): PreviousSetsSource {
  return { forExercise: async (slug) => bySlug[slug] ?? null };
}

// No signal: every request fails
const offline: PreviousSetsSource = {
  forExercise: async () => {
    throw new Error("Network request failed");
  },
};

function setup(
  storage = memoryStorage(),
  previousSets = fakePreviousSets(),
  plannedWorkouts: PlannedWorkoutSource = { current: async () => null },
) {
  const uploader = fakeUploader();
  const logbook = createLogbook({ storage, uploader, previousSets, plannedWorkouts, newId: () => crypto.randomUUID() });
  return { logbook, uploader, storage };
}

const at = (time: string) => new Date(`2026-10-24T${time}:00.000Z`);

// A finished Workout with one plank Set, started at the given time
async function finishPlank(logbook: ReturnType<typeof setup>["logbook"], startedAt: string) {
  await logbook.start(at(startedAt));
  const plank = await logbook.addWorkoutExercise(exercise("plank"));
  await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at(startedAt));
  const endedAt = new Date(at(startedAt).getTime() + 600_000);
  const result = await logbook.finish({ startedAt: at(startedAt), endedAt, now: endedAt });
  if (result.status !== "pending") throw new Error("Expected a Pending Workout");
  return result.workout;
}

describe("Logbook", () => {
  // Spec #246 story 42, #252: Finish's optional "How hard was that?" goes up with the Workout
  it("uploads how hard the Workout was when answered at Finish, and nothing when skipped", async () => {
    const { logbook, uploader } = setup();
    for (const [startedAt, howHard] of [
      ["09:00", 7],
      ["11:00", undefined],
    ] as const) {
      await logbook.start(at(startedAt));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at(startedAt));
      const endedAt = new Date(at(startedAt).getTime() + 600_000);
      await logbook.finish({ startedAt: at(startedAt), endedAt, now: endedAt, howHard });
    }

    await logbook.sync();

    expect(uploader.uploaded.map((workout) => workout.howHard)).toEqual([7, undefined]);
  });

  it("uploads a finished Workout once, with its Workout Exercises and Sets in order", async () => {
    const { logbook, uploader } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));
    await logbook.logSet(squat.id, { kind: "external", kg: 22.5, reps: 8 }, at("09:08"));
    await logbook.logSet(plank.id, { kind: "timed", seconds: 45 }, at("09:12"));

    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await logbook.sync();
    await logbook.sync();

    expect(uploader.uploaded).toHaveLength(1);
    expect(uploader.uploaded[0]).toMatchObject({
      startedAt: "2026-10-24T09:00:00.000Z",
      endedAt: "2026-10-24T09:30:00.000Z",
      workoutExercises: [
        {
          slug: "goblet-squat",
          loadType: "external",
          sets: [
            { kind: "external", kg: 20, reps: 10, loggedAt: "2026-10-24T09:05:00.000Z" },
            { kind: "external", kg: 22.5, reps: 8, loggedAt: "2026-10-24T09:08:00.000Z" },
          ],
        },
        {
          slug: "plank",
          loadType: "timed",
          sets: [{ kind: "timed", seconds: 45, loggedAt: "2026-10-24T09:12:00.000Z" }],
        },
      ],
    });
    expect(await logbook.inProgress()).toBeNull();
  });

  it("still has the in-progress Workout when rebuilt over the same storage", async () => {
    const { logbook, storage } = setup();
    await logbook.start(at("09:00"));
    const pushUp = await logbook.addWorkoutExercise(exercise("push-up"));
    await logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 12 }, at("09:05"));

    const rebuilt = setup(storage).logbook;

    expect(await rebuilt.inProgress()).toEqual(await logbook.inProgress());
    expect((await rebuilt.inProgress())?.workoutExercises[0].sets).toEqual([
      { kind: "bodyweight", reps: 12, loggedAt: "2026-10-24T09:05:00.000Z" },
    ]);
  });

  it("refuses to start while a Workout is in progress", async () => {
    const { logbook } = setup();
    const first = await logbook.start(at("09:00"));

    await expect(logbook.start(at("09:10"))).rejects.toThrow("already in progress");
    expect(await logbook.inProgress()).toEqual(first);
  });

  it("keeps the Sets of quick successive calls", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    await Promise.all([
      logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05")),
      logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 9 }, at("09:06")),
    ]);

    expect((await logbook.inProgress())?.workoutExercises[0].sets).toHaveLength(2);
  });

  it("keeps a finished Workout on the phone until an upload succeeds", async () => {
    const { logbook, uploader, storage } = setup();
    await logbook.start(at("09:00"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));
    await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));
    uploader.upload = async () => {
      throw new Error("No signal");
    };

    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:10"), now: at("09:10") });
    await expect(logbook.sync()).rejects.toThrow("No signal");

    expect(await logbook.inProgress()).toBeNull();

    // The app was killed and the signal came back
    const rebuilt = setup(storage);
    await rebuilt.logbook.sync();
    expect(rebuilt.uploader.uploaded).toHaveLength(1);
    expect(rebuilt.uploader.uploaded[0].workoutExercises[0].slug).toBe("plank");
  });

  it("refuses a Set that doesn't match the Workout Exercise's Load Type", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));

    await expect(logbook.logSet(plank.id, { kind: "bodyweight", reps: 10 }, at("09:05"))).rejects.toThrow();

    expect((await logbook.inProgress())?.workoutExercises[0].sets).toEqual([]);
  });

  // User story 19: a load entered in pounds is stored as its exact kg, never rounded
  it("keeps a weight entered in pounds as its exact kg", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    await logbook.logSet(squat.id, { kind: "external", kg: 11.33980925, reps: 10 }, at("09:05"));

    expect((await logbook.inProgress())?.workoutExercises[0].sets[0]).toMatchObject({ kg: 11.33980925 });
  });

  describe("finishing", () => {
    it("drops Workout Exercises with no Sets", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      await logbook.addWorkoutExercise(exercise("push-up"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:10"), now: at("09:10") });
      await logbook.sync();

      expect(uploader.uploaded[0].workoutExercises.map((we) => we.slug)).toEqual(["plank"]);
    });

    it("reports nothing to save when there are no Sets, and saves nothing", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      await logbook.addWorkoutExercise(exercise("plank"));

      const result = await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:10"), now: at("09:10") });
      await logbook.sync();

      expect(result).toEqual({ status: "nothing-to-save" });
      expect(uploader.uploaded).toEqual([]);
      expect(await logbook.inProgress()).not.toBeNull();
    });

    it("keeps start and end times edited for a backfilled Workout", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      await logbook.finish({
        startedAt: new Date("2026-10-23T18:00:00.000Z"),
        endedAt: new Date("2026-10-23T18:45:00.000Z"),
        now: at("09:10"),
      });
      await logbook.sync();

      expect(uploader.uploaded[0]).toMatchObject({
        startedAt: "2026-10-23T18:00:00.000Z",
        endedAt: "2026-10-23T18:45:00.000Z",
      });
    });

    it.each([
      ["an end before the start", at("09:30"), at("09:00"), "The end must be after the start"],
      ["an end in the future", at("09:00"), at("10:01"), "The end can't be in the future"],
      // #152: a Workout lasts at most 6 hours
      ["a Workout longer than 6 hours", at("03:00"), at("09:30"), "A Workout can last at most 6 hours"],
    ])("rejects %s and keeps the Workout in progress", async (_, startedAt, endedAt, message) => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      await expect(logbook.finish({ startedAt, endedAt, now: at("10:00") })).rejects.toThrow(
        new LogbookError(message, "endedAt"),
      );
      await logbook.sync();

      expect(uploader.uploaded).toEqual([]);
      expect(await logbook.inProgress()).not.toBeNull();
    });

    // #129: Edit times allows any start in the last 7 days, and names the start as what's wrong
    it("rejects a start more than 7 days back, naming the start", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      const finishing = logbook.finish({
        startedAt: new Date("2026-10-17T09:00:00.000Z"),
        endedAt: new Date("2026-10-17T10:00:00.000Z"),
        now: at("09:10"),
      });

      await expect(finishing).rejects.toThrow(new LogbookError("The start can't be more than 7 days ago", "startedAt"));
      await logbook.sync();
      expect(uploader.uploaded).toEqual([]);
    });

    it("keeps a start 7 days back", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      await logbook.finish({
        startedAt: new Date("2026-10-17T09:05:00.000Z"),
        endedAt: new Date("2026-10-17T10:00:00.000Z"),
        now: at("09:10"),
      });
      await logbook.sync();

      expect(uploader.uploaded[0]?.startedAt).toBe("2026-10-17T09:05:00.000Z");
    });
  });

  // #129, user story 24: a Workout not logged live, started for an earlier day, so it doesn't look like a skip
  describe("a Manual Workout for an earlier day", () => {
    const tuesdayEvening = new Date("2026-10-20T18:00:00.000Z");

    it("finishes on its own day, an hour long unless the times are edited", async () => {
      const { logbook, uploader } = setup();
      const workout = await logbook.start(at("09:00"), tuesdayEvening);
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      const times = finishTimes(workout, at("09:10"));
      await logbook.finish({ ...times, now: at("09:10") });
      await logbook.sync();

      expect(times).toEqual({ startedAt: tuesdayEvening, endedAt: new Date("2026-10-20T19:00:00.000Z") });
      expect(uploader.uploaded[0]).toMatchObject({
        startedAt: "2026-10-20T18:00:00.000Z",
        endedAt: "2026-10-20T19:00:00.000Z",
      });
    });

    it("isn't forgotten for having started days ago", async () => {
      const { logbook } = setup();
      await logbook.start(at("09:00"), tuesdayEvening);

      expect(await logbook.isStale(at("10:00"))).toBe(false);
    });

    it("finishes on its own day when it was forgotten", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"), tuesdayEvening);
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));

      await logbook.finishAtLastSet();
      await logbook.sync();

      expect(uploader.uploaded[0]).toMatchObject({
        startedAt: "2026-10-20T18:00:00.000Z",
        endedAt: "2026-10-20T19:00:00.000Z",
      });
    });

    it.each([
      ["more than 7 days back", new Date("2026-10-17T08:59:00.000Z")],
      ["in the future", at("09:01")],
    ])("can't start %s", async (_, startedAt) => {
      const { logbook } = setup();

      await expect(logbook.start(at("09:00"), startedAt)).rejects.toThrow(LogbookError);
      expect(await logbook.inProgress()).toBeNull();
    });

    it("finishes a live Workout from its start to now", async () => {
      const { logbook } = setup();
      const workout = await logbook.start(at("09:00"));

      expect(finishTimes(workout, at("09:40"))).toEqual({ startedAt: at("09:00"), endedAt: at("09:40") });
    });
  });

  describe("forgotten Workouts", () => {
    const after = (time: string, ms: number) => new Date(at(time).getTime() + ms);

    it("is stale only once more than 3 hours have passed since the last Set", async () => {
      const { logbook } = setup();
      await logbook.start(at("09:00"));
      const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:20"));
      await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:10"));

      expect(await logbook.isStale(at("12:20"))).toBe(false);
      expect(await logbook.isStale(after("12:20", 1))).toBe(true);
    });

    it("measures from the start when there are no Sets", async () => {
      const { logbook } = setup();
      await logbook.start(at("09:00"));
      await logbook.addWorkoutExercise(exercise("plank"));

      expect(await logbook.isStale(at("12:00"))).toBe(false);
      expect(await logbook.isStale(after("12:00", 1))).toBe(true);
    });

    it("finishes at the last Set, using its time as the end", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));
      await logbook.addWorkoutExercise(exercise("push-up"));
      const plank = await logbook.addWorkoutExercise(exercise("plank"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:05"));
      await logbook.logSet(plank.id, { kind: "timed", seconds: 45 }, at("09:40"));

      const result = await logbook.finishAtLastSet();
      await logbook.sync();

      expect(result.status).toBe("pending");
      expect(uploader.uploaded[0]).toMatchObject({
        startedAt: "2026-10-24T09:00:00.000Z",
        endedAt: "2026-10-24T09:40:00.000Z",
        workoutExercises: [{ slug: "plank" }],
      });
      expect(await logbook.inProgress()).toBeNull();
    });

    it("has nothing to save when finishing at the last Set of a Workout with no Sets", async () => {
      const { logbook, uploader } = setup();
      await logbook.start(at("09:00"));

      expect(await logbook.finishAtLastSet()).toEqual({ status: "nothing-to-save" });
      await logbook.sync();
      expect(uploader.uploaded).toEqual([]);
    });

    it("is never stale with no Workout in progress", async () => {
      const { logbook } = setup();

      expect(await logbook.isStale(at("23:00"))).toBe(false);
    });
  });

  it("still uploads the other Pending Workouts when one upload fails", async () => {
    const { logbook, uploader } = setup();
    const first = await finishPlank(logbook, "07:00");
    const second = await finishPlank(logbook, "08:00");
    const third = await finishPlank(logbook, "09:00");
    const upload = uploader.upload;
    uploader.upload = async (workout) => {
      if (workout.id === second.id) throw new Error("Server error");
      return upload(workout);
    };

    await expect(logbook.sync()).rejects.toThrow("Server error");

    expect(uploader.uploaded.map((w) => w.id)).toEqual([first.id, third.id]);
    expect((await logbook.pending()).map((w) => w.id)).toEqual([second.id]);
  });

  it("uploads each Pending Workout once when two syncs overlap", async () => {
    const { logbook, uploader } = setup();
    await finishPlank(logbook, "08:00");
    await finishPlank(logbook, "09:00");
    const upload = uploader.upload;
    // A slow connection, so the second sync starts while the first is still uploading
    uploader.upload = async (workout) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return upload(workout);
    };

    await Promise.all([logbook.sync(), logbook.sync()]);

    expect(uploader.uploaded).toHaveLength(2);
    expect(await logbook.pending()).toEqual([]);
  });

  it("keeps a Workout finished offline pending until the signal is back", async () => {
    const { logbook, uploader } = setup();
    const upload = uploader.upload;
    uploader.upload = async () => {
      throw new Error("No signal");
    };
    const workout = await finishPlank(logbook, "09:00");
    await expect(logbook.sync()).rejects.toThrow("No signal");

    expect(await logbook.pending()).toEqual([workout]);
    expect(uploader.uploaded).toEqual([]);

    uploader.upload = upload;
    await logbook.sync();

    expect(uploader.uploaded).toEqual([workout]);
    expect(await logbook.pending()).toEqual([]);
  });

  it("still has the Pending Workouts when rebuilt over the same storage", async () => {
    const { logbook, uploader, storage } = setup();
    uploader.upload = async () => {
      throw new Error("No signal");
    };
    const workout = await finishPlank(logbook, "09:00");

    expect(await setup(storage).logbook.pending()).toEqual([workout]);
  });

  it("never uploads a deleted Pending Workout", async () => {
    const { logbook, uploader } = setup();
    const kept = await finishPlank(logbook, "08:00");
    const deleted = await finishPlank(logbook, "09:00");

    await logbook.deletePending(deleted.id);
    await logbook.sync();

    expect(uploader.uploaded).toEqual([kept]);
    expect(await logbook.pending()).toEqual([]);
  });

  it("doesn't upload a Pending Workout deleted while a sync is under way", async () => {
    const { logbook, uploader } = setup();
    const first = await finishPlank(logbook, "08:00");
    const second = await finishPlank(logbook, "09:00");
    const upload = uploader.upload;
    uploader.upload = async (workout) => {
      // The user deletes the second one while the first is uploading
      if (workout.id === first.id) await logbook.deletePending(second.id);
      return upload(workout);
    };

    await logbook.sync();

    expect(uploader.uploaded).toEqual([first]);
    expect(await logbook.pending()).toEqual([]);
  });
});

// Spec #119 stories 10 and 11 (#125): Check-ins go up with Pending Workouts and retry the same way. Readiness reads the
// phone's own copy of the day's Check-in, so nothing here waits on the server
describe("Logbook: queued Check-ins", () => {
  const checkIn = (date: string, time: string, sleep = 3): DatedCheckIn => ({
    date,
    sleep,
    energy: 3,
    soreness: 2,
    checkedInAt: `${date}T${time}:00.000Z`,
  });

  it("uploads a queued Check-in once", async () => {
    const { logbook, uploader } = setup();
    const morning = checkIn("2026-10-24", "07:00");

    await logbook.queueCheckIn(morning);
    await logbook.sync();
    await logbook.sync();

    expect(uploader.uploadedCheckIns).toEqual([morning]);
  });

  it("keeps a Check-in made offline queued, even over a restart, until the signal is back", async () => {
    const { logbook, uploader, storage } = setup();
    const uploadCheckIn = uploader.uploadCheckIn;
    uploader.uploadCheckIn = async () => {
      throw new Error("No signal");
    };
    const morning = checkIn("2026-10-24", "07:00");
    await logbook.queueCheckIn(morning);

    await expect(logbook.sync()).rejects.toThrow("No signal");
    expect(uploader.uploadedCheckIns).toEqual([]);

    const rebuilt = setup(storage);
    rebuilt.uploader.uploadCheckIn = uploadCheckIn;
    await rebuilt.logbook.sync();
    await rebuilt.logbook.sync();

    expect(uploader.uploadedCheckIns).toEqual([morning]);
  });

  it("uploads only the latest Check-in for a date when the user changes it before it uploads", async () => {
    const { logbook, uploader } = setup();
    const yesterday = checkIn("2026-10-23", "07:00");
    const morning = checkIn("2026-10-24", "07:00", 1);
    const changed = checkIn("2026-10-24", "07:05", 4);

    await logbook.queueCheckIn(yesterday);
    await logbook.queueCheckIn(morning);
    await logbook.queueCheckIn(changed);
    await logbook.sync();

    expect(uploader.uploadedCheckIns).toEqual([yesterday, changed]);
  });

  it("still uploads a Check-in changed while the earlier one was uploading", async () => {
    const { logbook, uploader } = setup();
    const morning = checkIn("2026-10-24", "07:00", 1);
    const changed = checkIn("2026-10-24", "07:05", 4);
    const uploadCheckIn = uploader.uploadCheckIn;
    uploader.uploadCheckIn = async (sent) => {
      // The user changes it while the first one is on its way
      if (sent.checkedInAt === morning.checkedInAt) await logbook.queueCheckIn(changed);
      return uploadCheckIn(sent);
    };

    await logbook.queueCheckIn(morning);
    await logbook.sync();
    await logbook.sync();

    expect(uploader.uploadedCheckIns).toEqual([morning, changed]);
  });

  it("uploads Pending Workouts and Check-ins independently: one failing doesn't hold up the other", async () => {
    const { logbook, uploader } = setup();
    const morning = checkIn("2026-10-24", "07:00");
    uploader.uploadCheckIn = async () => {
      throw new Error("Server error");
    };
    await logbook.queueCheckIn(morning);
    const workout = await finishPlank(logbook, "09:00");

    await expect(logbook.sync()).rejects.toThrow("Server error");

    expect(uploader.uploaded).toEqual([workout]);
    expect(await logbook.pending()).toEqual([]);
  });

  it("refuses a Check-in with a rating outside 1 to 5", async () => {
    const { logbook } = setup();

    await expect(logbook.queueCheckIn({ ...checkIn("2026-10-24", "07:00"), sleep: 6 })).rejects.toThrow(LogbookError);
  });

  it("clears queued Check-ins on sign-out, so none upload as the next user", async () => {
    const { logbook, uploader } = setup();
    await logbook.queueCheckIn(checkIn("2026-10-24", "07:00"));

    await logbook.clear();
    await logbook.sync();

    expect(uploader.uploadedCheckIns).toEqual([]);
  });
});

// Spec #246 story 9 (#247): an Activity logged offline is Pending, like a Pending Workout, and uploads later. It
// changes the plan (ADR 0012), so the phone's copy is stale until the plan that counts it arrives
describe("Logbook: Pending Activities", () => {
  const run = (endedAt: string, more: Partial<Activity> = {}): Activity => ({
    id: crypto.randomUUID(),
    type: "run",
    minutes: 45,
    effort: "hard",
    date: "2026-10-24",
    endedAt: at(endedAt).toISOString(),
    loggedAt: at("20:00").toISOString(),
    ...more,
  });
  const noSignal = async () => {
    throw new Error("No signal");
  };
  const squatPlan: PlannedWorkout = {
    id: "3b241101-e2bb-4255-8caf-4136c566a962",
    status: "current",
    weekStart: "2026-10-19",
    createdAt: "2026-10-24T08:00:00.000Z",
    plannedExercises: [{ slug: "goblet-squat", sets: 3, target: { unit: "kg", kg: 20, reps: 8 } }],
  };

  it("uploads a logged Activity once", async () => {
    const { logbook, uploader } = setup();
    const evening = run("18:00");

    await logbook.logActivity(evening);
    await logbook.sync();
    await logbook.sync();

    expect(uploader.uploadedActivities).toEqual([evening]);
    expect(await logbook.pendingActivities()).toEqual([]);
  });

  it("keeps an Activity logged offline Pending, even over a restart, until the signal is back", async () => {
    const { logbook, uploader, storage } = setup();
    const uploadActivity = uploader.uploadActivity;
    uploader.uploadActivity = noSignal;
    const evening = run("18:00");
    await logbook.logActivity(evening);

    await expect(logbook.sync()).rejects.toThrow("No signal");
    expect(await setup(storage).logbook.pendingActivities()).toEqual([evening]);

    const rebuilt = setup(storage);
    rebuilt.uploader.uploadActivity = uploadActivity;
    await rebuilt.logbook.sync();

    expect(uploader.uploadedActivities).toEqual([evening]);
    expect(await rebuilt.logbook.pendingActivities()).toEqual([]);
  });

  // Story 10: a Pending Activity is edited on the phone, so the edit is what uploads
  it("replaces a Pending Activity logged again with the same id", async () => {
    const { logbook, uploader } = setup();
    uploader.uploadActivity = noSignal;
    const evening = run("18:00");
    const edited = { ...evening, minutes: 60 };

    await logbook.logActivity(evening);
    await logbook.logActivity(edited);

    expect(await logbook.pendingActivities()).toEqual([edited]);
  });

  // Story 11
  it("drops a deleted Pending Activity, so it never uploads", async () => {
    const { logbook, uploader } = setup();
    const evening = run("18:00");
    await logbook.logActivity(evening);

    await logbook.deletePendingActivity(evening.id);
    await logbook.sync();

    expect(uploader.uploadedActivities).toEqual([]);
  });

  it("refuses an Activity that ends after it was logged, naming the end", async () => {
    const { logbook } = setup();

    await expect(logbook.logActivity(run("21:00"))).rejects.toMatchObject({ field: "endedAt" });
    await expect(logbook.logActivity(run("18:00", { type: "sport" }))).rejects.toThrow(LogbookError);
    expect(await logbook.pendingActivities()).toEqual([]);
  });

  it("uploads Pending Workouts and Activities independently: one failing doesn't hold up the other", async () => {
    const { logbook, uploader } = setup();
    uploader.uploadActivity = async () => {
      throw new Error("Server error");
    };
    await logbook.logActivity(run("18:00"));
    const workout = await finishPlank(logbook, "09:00");

    await expect(logbook.sync()).rejects.toThrow("Server error");

    expect(uploader.uploaded).toEqual([workout]);
  });

  // Story 12: a Pending Activity changes the plan, so the copy is stale until the plan that counts it arrives
  it("makes the Planned Workout stale while Pending and until the next plan arrives", async () => {
    const { logbook, uploader } = setup(memoryStorage(), fakePreviousSets(), { current: async () => squatPlan });
    await logbook.refreshPlannedWorkout();
    const uploadActivity = uploader.uploadActivity;
    uploader.uploadActivity = noSignal;

    await logbook.logActivity(run("18:00"));
    await logbook.sync().catch(() => {});
    expect((await logbook.plannedWorkout()).stale).toBe(true);

    uploader.uploadActivity = uploadActivity;
    await logbook.sync();
    expect((await logbook.plannedWorkout()).stale).toBe(true);

    await logbook.refreshPlannedWorkout();
    expect((await logbook.plannedWorkout()).stale).toBe(false);
  });

  it("counts Pending Activities among what signing out would lose, and clears them on sign-out", async () => {
    const { logbook, uploader } = setup();
    uploader.uploadActivity = noSignal;
    await logbook.logActivity(run("18:00"));
    expect(await logbook.pendingCount()).toBe(1);

    await logbook.clear();

    expect(await logbook.pendingActivities()).toEqual([]);
    expect(await logbook.pendingCount()).toBe(0);
  });
});

describe("Logbook: correcting the in-progress Workout", () => {
  it("drafts the next Set from the previous Set, and nothing for the first Set", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    expect(logbook.nextSetDraft(squat)).toBeNull();

    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));
    const afterTwo = await logbook.logSet(squat.id, { kind: "external", kg: 22.5, reps: 8 }, at("09:08"));

    expect(logbook.nextSetDraft(afterTwo)).toEqual({ kind: "external", kg: 22.5, reps: 8 });
  });

  it("saves an edited Set, keeping when it was logged", async () => {
    const { logbook, storage } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 9 }, at("09:08"));

    await logbook.editSet(squat.id, 0, { kind: "external", kg: 22.5, reps: 10 });

    const rebuilt = setup(storage).logbook;
    expect((await rebuilt.inProgress())?.workoutExercises[0].sets).toEqual([
      { kind: "external", kg: 22.5, reps: 10, loggedAt: "2026-10-24T09:05:00.000Z" },
      { kind: "external", kg: 20, reps: 9, loggedAt: "2026-10-24T09:08:00.000Z" },
    ]);
  });

  it("refuses an edit that makes a Set invalid, keeping the Set as it was", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));

    await expect(logbook.editSet(squat.id, 0, { kind: "external", kg: 20, reps: 0 })).rejects.toThrow(LogbookError);

    expect((await logbook.inProgress())?.workoutExercises[0].sets).toEqual([
      { kind: "external", kg: 20, reps: 10, loggedAt: "2026-10-24T09:05:00.000Z" },
    ]);
  });

  it("saves a deleted Set, and drafts the next Set from the Set now last", async () => {
    const { logbook, storage } = setup();
    await logbook.start(at("09:00"));
    const pushUp = await logbook.addWorkoutExercise(exercise("push-up"));
    await logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 12 }, at("09:05"));
    await logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 120 }, at("09:08"));

    await logbook.deleteSet(pushUp.id, 1);

    const rebuilt = setup(storage).logbook;
    const [workoutExercise] = (await rebuilt.inProgress())?.workoutExercises ?? [];
    expect(workoutExercise.sets).toEqual([{ kind: "bodyweight", reps: 12, loggedAt: "2026-10-24T09:05:00.000Z" }]);
    expect(rebuilt.nextSetDraft(workoutExercise)).toEqual({ kind: "bodyweight", reps: 12 });
  });

  it("saves a removed Workout Exercise, with its Sets", async () => {
    const { logbook, storage } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));

    await logbook.removeWorkoutExercise(squat.id);

    const rebuilt = setup(storage).logbook;
    expect((await rebuilt.inProgress())?.workoutExercises.map((we) => we.id)).toEqual([plank.id]);
  });

  it("saves a reordered Workout, and uploads it in that order", async () => {
    const { logbook, storage } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    const pushUp = await logbook.addWorkoutExercise(exercise("push-up"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));
    await logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 12 }, at("09:10"));
    await logbook.logSet(plank.id, { kind: "timed", seconds: 45 }, at("09:15"));

    await logbook.moveWorkoutExercise(plank.id, 0);

    const rebuilt = setup(storage);
    expect((await rebuilt.logbook.inProgress())?.workoutExercises.map((we) => we.slug)).toEqual([
      "plank",
      "goblet-squat",
      "push-up",
    ]);

    await rebuilt.logbook.moveWorkoutExercise(squat.id, 2);
    await rebuilt.logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await rebuilt.logbook.sync();
    expect(rebuilt.uploader.uploaded[0].workoutExercises.map((we) => we.slug)).toEqual([
      "plank",
      "push-up",
      "goblet-squat",
    ]);
  });

  it("refuses to move a Workout Exercise outside the Workout", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    await logbook.addWorkoutExercise(exercise("plank"));

    await expect(logbook.moveWorkoutExercise(squat.id, 2)).rejects.toThrow(LogbookError);
    await expect(logbook.moveWorkoutExercise(squat.id, -1)).rejects.toThrow(LogbookError);

    expect((await logbook.inProgress())?.workoutExercises.map((we) => we.slug)).toEqual(["goblet-squat", "plank"]);
  });

  it("discards the in-progress Workout without uploading it, so a new one can start", async () => {
    const { logbook, storage } = setup();
    await logbook.start(at("09:00"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));
    await logbook.logSet(plank.id, { kind: "timed", seconds: 45 }, at("09:05"));

    await logbook.discard();

    const rebuilt = setup(storage);
    expect(await rebuilt.logbook.inProgress()).toBeNull();
    await rebuilt.logbook.sync();
    expect(rebuilt.uploader.uploaded).toEqual([]);
    await expect(rebuilt.logbook.start(at("10:00"))).resolves.toMatchObject({ startedAt: "2026-10-24T10:00:00.000Z" });
  });
});

describe("Logbook: signing out", () => {
  it("reports how many Pending Workouts would be lost, counting down as they upload", async () => {
    const { logbook, uploader } = setup();
    const upload = uploader.upload;
    uploader.upload = async () => {
      throw new Error("No signal");
    };
    expect(await logbook.pendingCount()).toBe(0);
    await finishPlank(logbook, "08:00");
    await finishPlank(logbook, "09:00");
    await logbook.start(at("10:00"));
    expect(await logbook.pendingCount()).toBe(2);

    await logbook.sync().catch(() => {});
    expect(await logbook.pendingCount()).toBe(2);

    uploader.upload = upload;
    await logbook.sync();
    expect(await logbook.pendingCount()).toBe(0);
  });

  it("clears the in-progress and Pending Workouts from the phone, so none upload", async () => {
    const { logbook, uploader, storage } = setup();
    uploader.upload = async () => {
      throw new Error("No signal");
    };
    await finishPlank(logbook, "08:00");
    await finishPlank(logbook, "09:00");
    await logbook.start(at("10:00"));
    const plank = await logbook.addWorkoutExercise(exercise("plank"));
    await logbook.logSet(plank.id, { kind: "timed", seconds: 45 }, at("10:05"));

    await logbook.clear();

    const rebuilt = setup(storage);
    expect(await rebuilt.logbook.inProgress()).toBeNull();
    expect(await rebuilt.logbook.pending()).toEqual([]);
    await rebuilt.logbook.sync();
    expect(rebuilt.uploader.uploaded).toEqual([]);
  });
});

describe("Logbook: Previous Sets", () => {
  // Goblet squats the server has from Tuesday
  const fromServer: PreviousSets = {
    startedAt: "2026-10-20T09:00:00.000Z",
    endedAt: "2026-10-20T09:45:00.000Z",
    sets: [
      { kind: "external", kg: 18, reps: 10, loggedAt: "2026-10-20T09:10:00.000Z" },
      { kind: "external", kg: 18, reps: 8, loggedAt: "2026-10-20T09:13:00.000Z" },
    ],
  };

  it("saves the server's Previous Sets with the Workout Exercise", async () => {
    const { logbook } = setup(memoryStorage(), fakePreviousSets({ "goblet-squat": fromServer }));
    await logbook.start(at("09:00"));

    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    expect(squat.previousSets).toEqual(fromServer);
    expect((await logbook.inProgress())?.workoutExercises[0].previousSets).toEqual(fromServer);
  });

  it("still has the Previous Sets when rebuilt over the same storage", async () => {
    const { logbook, storage } = setup(memoryStorage(), fakePreviousSets({ "goblet-squat": fromServer }));
    await logbook.start(at("09:00"));
    await logbook.addWorkoutExercise(exercise("goblet-squat"));

    const rebuilt = setup(storage, offline).logbook;

    expect((await rebuilt.inProgress())?.workoutExercises[0].previousSets).toEqual(fromServer);
  });

  // Finishes a Workout of goblet squats at 08:00 that stays on the phone: the server can't take it
  async function pendingSquats(storage: DeviceStorage) {
    const { logbook } = setup(storage, offline);
    await logbook.start(at("08:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 6 }, at("08:10"));
    await logbook.finish({ startedAt: at("08:00"), endedAt: at("08:40"), now: at("08:40") });
  }

  const fromPending: PreviousSets = {
    startedAt: "2026-10-24T08:00:00.000Z",
    endedAt: "2026-10-24T08:40:00.000Z",
    sets: [{ kind: "external", kg: 20, reps: 6, loggedAt: "2026-10-24T08:10:00.000Z" }],
  };

  it("takes a Pending Workout newer than the server's", async () => {
    const storage = memoryStorage();
    await pendingSquats(storage);
    const { logbook } = setup(storage, fakePreviousSets({ "goblet-squat": fromServer }));
    await logbook.start(at("09:00"));

    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    expect(squat.previousSets).toEqual(fromPending);
  });

  it("takes the server's when it's newer than any Pending Workout", async () => {
    const storage = memoryStorage();
    await pendingSquats(storage);
    const newer = { ...fromServer, startedAt: "2026-10-24T08:30:00.000Z", endedAt: "2026-10-24T08:50:00.000Z" };
    const { logbook } = setup(storage, fakePreviousSets({ "goblet-squat": newer }));
    await logbook.start(at("09:00"));

    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    expect(squat.previousSets).toEqual(newer);
  });

  it("with no signal, takes them from a Pending Workout", async () => {
    const storage = memoryStorage();
    await pendingSquats(storage);
    const { logbook } = setup(storage, offline);
    await logbook.start(at("09:00"));

    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    expect(squat.previousSets).toEqual(fromPending);
  });

  it("with no signal and no Pending Workout with the Exercise, adds it with no Previous Sets", async () => {
    const { logbook } = setup(memoryStorage(), offline);
    await logbook.start(at("09:00"));

    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));

    expect(squat.previousSets).toBeUndefined();
    expect(await logbook.inProgress()).toMatchObject({ workoutExercises: [{ slug: "goblet-squat" }] });
  });

  it("uploads the finished Workout without Previous Sets", async () => {
    const { logbook, uploader } = setup(memoryStorage(), fakePreviousSets({ "goblet-squat": fromServer }));
    await logbook.start(at("09:00"));
    const squat = await logbook.addWorkoutExercise(exercise("goblet-squat"));
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 10 }, at("09:05"));

    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await logbook.sync();

    expect(uploader.uploaded[0].workoutExercises).toEqual([
      {
        slug: "goblet-squat",
        loadType: "external",
        sets: [{ kind: "external", kg: 20, reps: 10, loggedAt: "2026-10-24T09:05:00.000Z" }],
      },
    ]);
  });
});

describe("Logbook: Assessment Workouts", () => {
  // Dumbbells only, a pair of each of these
  const dumbbellsOnly: EquipmentProfile = {
    id: "home",
    name: "Home",
    location: "home",
    isPrimary: true,
    tags: ["dumbbells"],
    loads: { dumbbells: { kind: "fixed", weightsKg: [8, 10, 12, 14, 16, 20] } },
  };
  const user = { injuries: [], bodyProfile: { weightKg: 80, gender: "male" } } satisfies Pick<
    UserProfile,
    "injuries"
  > & { bodyProfile: BodyProfile };

  it("adds the tests in order, squat, push, hinge, pull and core, each the first the dumbbells allow", async () => {
    const { logbook } = setup();

    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));

    expect(workout.assessment).toBe("single");
    expect(workout.workoutExercises.map((we) => we.slug)).toEqual([
      "goblet-squat",
      "dumbbell-floor-press",
      "dumbbell-romanian-deadlift",
      "one-arm-dumbbell-row",
      "plank",
    ]);
    expect(await logbook.inProgress()).toEqual(workout);
  });

  it("skips tests flagged against the user's injuries, leaving out a Pattern with none safe", async () => {
    const { logbook } = setup();
    const bodyweightOnly: EquipmentProfile = { ...dumbbellsOnly, tags: [], loads: {} };

    // The dumbbell Romanian deadlift is flagged for a lower back injury; every push, push-up included, for a wrist one
    const backInjury = await logbook.startAssessment(
      { equipmentProfile: dumbbellsOnly, ...user, injuries: ["lower_back"] },
      at("09:00"),
    );
    await logbook.discard();
    const wristInjury = await logbook.startAssessment(
      { equipmentProfile: { ...bodyweightOnly, tags: ["table"] }, ...user, injuries: ["wrist"] },
      at("10:00"),
    );

    expect(backInjury.workoutExercises.map((we) => we.slug)).toEqual([
      "goblet-squat",
      "dumbbell-floor-press",
      "single-leg-glute-bridge",
      "one-arm-dumbbell-row",
      "plank",
    ]);
    expect(wristInjury.workoutExercises.map((we) => we.slug)).toEqual([
      "bodyweight-squat",
      "single-leg-glute-bridge",
      "inverted-row",
      "plank",
    ]);
  });

  it("refuses to add, remove or reorder its Exercises", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const [squat] = workout.workoutExercises;

    await expect(logbook.addWorkoutExercise(exercise("plank"))).rejects.toThrow(LogbookError);
    await expect(logbook.removeWorkoutExercise(squat.id)).rejects.toThrow(LogbookError);
    await expect(logbook.moveWorkoutExercise(squat.id, 1)).rejects.toThrow(LogbookError);
    expect(await logbook.inProgress()).toEqual(workout);
  });

  it("refuses a weighted test Set without an RPE", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const [squat] = workout.workoutExercises;

    await expect(logbook.logSet(squat.id, { kind: "external", kg: 10, reps: 5 }, at("09:05"))).rejects.toThrow(
      "Rate how hard the Set felt",
    );
    await logbook.logSet(squat.id, { kind: "external", kg: 10, reps: 5, rpe: 7 }, at("09:05"));
    await expect(logbook.editSet(squat.id, 0, { kind: "external", kg: 10, reps: 5 })).rejects.toThrow(LogbookError);
    expect((await logbook.inProgress())?.workoutExercises[0].sets).toEqual([
      { kind: "external", kg: 10, reps: 5, rpe: 7, loggedAt: "2026-10-24T09:05:00.000Z" },
    ]);
  });

  it("suggests each next load from the actual dumbbells until a Set at RPE 9 marks the test done", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const squatId = workout.workoutExercises[0].id;
    const logAndSuggest = async (kg: number, rpe: number) => {
      const squat = await logbook.logSet(squatId, { kind: "external", kg, reps: 5, rpe }, at("09:05"));
      return logbook.protocolState(workout, squat, dumbbellsOnly);
    };

    // An easy Set jumps further; the suggestion is always a dumbbell the user has
    expect(await logAndSuggest(8, 6)).toEqual({ status: "working-up", suggestedKg: 10 });
    expect(await logAndSuggest(10, 7)).toEqual({ status: "working-up", suggestedKg: 12 });
    expect(await logAndSuggest(12, 8)).toEqual({ status: "working-up", suggestedKg: 14 });
    expect(await logAndSuggest(14, 8)).toEqual({ status: "working-up", suggestedKg: 16 });
    expect(await logAndSuggest(16, 9)).toEqual({ status: "done" });
  });

  it("refuses another Set once a weighted test has its top Set, until that Set is corrected", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const squatId = workout.workoutExercises[0].id;
    await logbook.logSet(squatId, { kind: "external", kg: 16, reps: 5, rpe: 9 }, at("09:05"));

    await expect(logbook.logSet(squatId, { kind: "external", kg: 20, reps: 5, rpe: 9 }, at("09:06"))).rejects.toThrow(
      "This test is done",
    );
    await logbook.editSet(squatId, 0, { kind: "external", kg: 16, reps: 5, rpe: 8 });
    await logbook.logSet(squatId, { kind: "external", kg: 20, reps: 5, rpe: 9 }, at("09:07"));
    expect((await logbook.inProgress())?.workoutExercises[0].sets).toHaveLength(2);
  });

  it("ends the test as load-limited when the heaviest dumbbell passes 12 reps short of RPE 9", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const squatId = workout.workoutExercises[0].id;
    const log = async (kg: number, reps: number, rpe: number) =>
      logbook.protocolState(
        workout,
        await logbook.logSet(squatId, { kind: "external", kg, reps, rpe }, at("09:05")),
        dumbbellsOnly,
      );

    // At the heaviest dumbbell it says so, and suggests the same again
    expect(await log(16, 5, 6)).toEqual({ status: "working-up", suggestedKg: 20 });
    expect(await log(20, 5, 6)).toEqual({ status: "at-heaviest", suggestedKg: 20 });
    expect(await log(20, 13, 8)).toEqual({ status: "load-limited" });
  });

  it("reports the next test as the first one without a result, skipping done and load-limited tests", async () => {
    const { logbook } = setup();
    const started = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const [squat, push, hinge, pull, core] = started.workoutExercises;
    const progress = async () => logbook.testProgress((await logbook.inProgress())!, dumbbellsOnly);

    expect(await progress()).toEqual({ nextTestId: squat.id, allDone: false });
    // The hinge is done out of order; the squat is still next
    await logbook.logSet(hinge.id, { kind: "external", kg: 16, reps: 5, rpe: 9 }, at("09:05"));
    expect(await progress()).toEqual({ nextTestId: squat.id, allDone: false });
    // Past 12 reps at the heaviest dumbbell ends the squat as load-limited
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 13, rpe: 8 }, at("09:10"));
    expect(await progress()).toEqual({ nextTestId: push.id, allDone: false });
    await logbook.logSet(push.id, { kind: "external", kg: 12, reps: 5, rpe: 9 }, at("09:12"));
    await logbook.logSet(pull.id, { kind: "external", kg: 16, reps: 5, rpe: 9 }, at("09:14"));
    expect(await progress()).toEqual({ nextTestId: core.id, allDone: false });
    await logbook.logSet(core.id, { kind: "timed", seconds: 60 }, at("09:15"));
    expect(await progress()).toEqual({ nextTestId: undefined, allDone: true });
  });

  it("suggests a heavier dumbbell when a lighter one passes 12 reps short of RPE 9", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const squat = await logbook.logSet(
      workout.workoutExercises[0].id,
      { kind: "external", kg: 16, reps: 13, rpe: 8 },
      at("09:05"),
    );

    expect(logbook.protocolState(workout, squat, dumbbellsOnly)).toEqual({ status: "working-up", suggestedKg: 20 });
  });

  it("keeps working up when a Set stops at 12 reps or fewer short of RPE 9", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const squat = await logbook.logSet(
      workout.workoutExercises[0].id,
      { kind: "external", kg: 20, reps: 12, rpe: 8 },
      at("09:05"),
    );

    expect(logbook.protocolState(workout, squat, dumbbellsOnly)).toEqual({ status: "at-heaviest", suggestedKg: 20 });
  });

  it("suggests a conservative first load the dumbbells actually have", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const [squat, , hinge] = workout.workoutExercises.map((we) => logbook.protocolState(workout, we, dumbbellsOnly));

    // An 80 kg man likely has a goblet squat maximum of about 32 kg and a dumbbell Romanian deadlift of about 30 kg
    // per dumbbell
    for (const state of [squat, hinge]) {
      expect(state.status).toBe("working-up");
      const kg = state.status === "working-up" ? state.suggestedKg : null;
      expect([8, 10, 12, 14, 16, 20]).toContain(kg);
      expect(kg).toBeLessThan(25);
    }
  });

  it("suggests a lighter first load for a lighter user", async () => {
    const firstLoad = async (profile: BodyProfile) => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment(
        { equipmentProfile: dumbbellsOnly, injuries: [], bodyProfile: profile },
        at("09:00"),
      );
      const state = logbook.protocolState(workout, workout.workoutExercises[0], dumbbellsOnly);
      return state.status === "working-up" ? state.suggestedKg : null;
    };

    expect(await firstLoad({ weightKg: 55, gender: "female" })).toBeLessThan((await firstLoad(user.bodyProfile)) ?? 0);
  });

  it("keeps suggesting from the body weight and gender it started with", async () => {
    const { logbook } = setup();
    await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));

    // The screen reads the In-progress Workout back, whatever the profile says by now
    const workout = await logbook.inProgress();
    if (!workout) throw new Error("No In-progress Workout");
    expect(workout.bodyProfile).toEqual({ weightKg: 80, gender: "male" });
    expect(logbook.protocolState(workout, workout.workoutExercises[0], dumbbellsOnly)).toEqual({
      status: "working-up",
      suggestedKg: 16,
    });
  });

  it("starts a barbell test no lighter than the bar", async () => {
    const homeGym: EquipmentProfile = {
      ...dumbbellsOnly,
      tags: ["barbell", "plates", "power_rack", "flat_bench"],
      loads: { barbell: { barKg: 20, platesKg: [5, 10, 20] } },
    };
    const { logbook } = setup();
    const workout = await logbook.startAssessment(
      { equipmentProfile: homeGym, injuries: [], bodyProfile: { weightKg: 45, gender: "female" } },
      at("09:00"),
    );

    expect(workout.workoutExercises[1].slug).toBe("barbell-bench-press");
    expect(logbook.protocolState(workout, workout.workoutExercises[1], homeGym)).toEqual({
      status: "working-up",
      suggestedKg: 20,
    });
  });

  it("steps a barbell test through bar-plus-plate-pair loads", async () => {
    const homeGym: EquipmentProfile = {
      ...dumbbellsOnly,
      tags: ["barbell", "plates", "power_rack"],
      loads: { barbell: { barKg: 20, platesKg: [5, 10, 20] } },
    };
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: homeGym, ...user }, at("09:00"));
    const squat = await logbook.logSet(
      workout.workoutExercises[0].id,
      { kind: "external", kg: 60, reps: 5, rpe: 8 },
      at("09:05"),
    );

    expect(squat.slug).toBe("back-squat");
    // The smallest pair is 2 x 5 kg, so the next load up is 70
    expect(logbook.protocolState(workout, squat, homeGym)).toEqual({ status: "working-up", suggestedKg: 70 });
  });

  it("drafts the next Set without the last Set's RPE, so each Set is rated afresh", async () => {
    const { logbook } = setup();
    const { workoutExercises } = await logbook.startAssessment(
      { equipmentProfile: dumbbellsOnly, ...user },
      at("09:00"),
    );
    const squat = await logbook.logSet(
      workoutExercises[0].id,
      { kind: "external", kg: 10, reps: 5, rpe: 7 },
      at("09:05"),
    );

    expect(logbook.nextSetDraft(squat)).toEqual({ kind: "external", kg: 10, reps: 5 });
  });

  it("drafts a weighted test's next Set at the suggested load, for 5 reps", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
    const squat = await logbook.logSet(
      workout.workoutExercises[0].id,
      { kind: "external", kg: 10, reps: 6, rpe: 7 },
      at("09:05"),
    );

    const protocol = logbook.protocolState(workout, squat, dumbbellsOnly);
    expect(logbook.nextSetDraft(squat, protocol)).toEqual({ kind: "external", kg: 12, reps: 5 });
  });

  describe("with no equipment", () => {
    const bodyweightOnly: EquipmentProfile = { ...dumbbellsOnly, tags: [], loads: {} };

    it("adds bodyweight tests and the plank", async () => {
      const { logbook } = setup();

      const a = await logbook.startAssessment({ equipmentProfile: bodyweightOnly, ...user }, at("09:00"));

      expect(a.workoutExercises.map((we) => we.slug)).toEqual([
        "bodyweight-squat",
        "push-up",
        "single-leg-glute-bridge",
        "plank",
      ]);
    });

    it("asks for one Set of as many reps as possible, unrated, and is done after it", async () => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bodyweightOnly, ...user }, at("09:00"));
      const [, pushUp] = workout.workoutExercises;

      expect(pushUp.slug).toBe("push-up");
      expect(logbook.protocolState(workout, pushUp, bodyweightOnly)).toEqual({ status: "one-set" });
      const logged = await logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 18 }, at("09:05"));
      expect(logged.sets).toEqual([{ kind: "bodyweight", reps: 18, loggedAt: "2026-10-24T09:05:00.000Z" }]);
      expect(logbook.protocolState(workout, logged, bodyweightOnly)).toEqual({ status: "done" });
    });

    it("refuses a second Set on a bodyweight test", async () => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bodyweightOnly, ...user }, at("09:00"));
      const [, pushUp] = workout.workoutExercises;
      await logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 18 }, at("09:05"));

      await expect(logbook.logSet(pushUp.id, { kind: "bodyweight", reps: 20 }, at("09:06"))).rejects.toThrow(
        "This test is done",
      );
      expect((await logbook.inProgress())?.workoutExercises[1].sets).toHaveLength(1);
    });

    it("logs the plank's Set in seconds held, unrated", async () => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bodyweightOnly, ...user }, at("09:00"));
      const plank = workout.workoutExercises[3];

      expect(logbook.protocolState(workout, plank, bodyweightOnly)).toEqual({ status: "one-set" });
      const logged = await logbook.logSet(plank.id, { kind: "timed", seconds: 75 }, at("09:20"));
      expect(logged.sets).toEqual([{ kind: "timed", seconds: 75, loggedAt: "2026-10-24T09:20:00.000Z" }]);
      expect(logbook.protocolState(workout, logged, bodyweightOnly)).toEqual({ status: "done" });
    });
  });

  // Spec #176 story 8
  describe("a pull-up test", () => {
    const bar: EquipmentProfile = { ...dumbbellsOnly, tags: ["pull_up_bar"], loads: {} };
    const pullOf = (workout: Awaited<ReturnType<Logbook["startAssessment"]>>) => workout.workoutExercises[3];

    it("is swapped for the inverted row in its place, with that Exercise's Previous Sets", async () => {
      const previous = {
        startedAt: "2026-10-01T09:00:00.000Z",
        endedAt: "2026-10-01T10:00:00.000Z",
        sets: [{ kind: "bodyweight" as const, reps: 9, loggedAt: "2026-10-01T09:10:00.000Z" }],
      };
      const { logbook } = setup(memoryStorage(), fakePreviousSets({ "inverted-row": previous }));
      const workout = await logbook.startAssessment({ equipmentProfile: bar, ...user }, at("09:00"));
      const pull = pullOf(workout);
      expect(pull.slug).toBe("pull-up");

      await logbook.swapTest(pull.id, bar, []);

      const swapped = (await logbook.inProgress())!.workoutExercises;
      expect(swapped.map(({ slug }) => slug)).toEqual([
        "bodyweight-squat",
        "push-up",
        "single-leg-glute-bridge",
        "inverted-row",
        "plank",
      ]);
      expect(swapped[3]).toEqual({
        id: pull.id,
        slug: "inverted-row",
        loadType: "bodyweight",
        sets: [],
        previousSets: previous,
      });
    });

    it("swaps with no signal", async () => {
      const { logbook } = setup(memoryStorage(), offline);
      const workout = await logbook.startAssessment({ equipmentProfile: bar, ...user }, at("09:00"));
      await logbook.swapTest(pullOf(workout).id, bar, []);
      expect((await logbook.inProgress())!.workoutExercises[3].slug).toBe("inverted-row");
    });

    it("refuses a swap that isn't offered, or once it has a Set", async () => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bar, ...user }, at("09:00"));
      const pull = pullOf(workout);
      await expect(logbook.swapTest(pull.id, { ...bar, tags: ["rings"] }, [])).rejects.toThrow(LogbookError);
      await logbook.logSet(pull.id, { kind: "bodyweight", reps: 2 }, at("09:05"));
      await expect(logbook.swapTest(pull.id, bar, [])).rejects.toThrow(LogbookError);
      expect((await logbook.inProgress())!.workoutExercises[3].slug).toBe("pull-up");
    });

    it("is skipped, so the next test follows it and it doesn't hold up finishing", async () => {
      const { logbook, uploader } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bar, ...user }, at("09:00"));
      const [squat, push, hinge, pull, plank] = workout.workoutExercises;
      for (const { id } of [squat, push, hinge]) {
        await logbook.logSet(id, { kind: "bodyweight", reps: 10 }, at("09:05"));
      }
      const progress = async () => logbook.testProgress((await logbook.inProgress())!, bar);
      expect(await progress()).toEqual({ nextTestId: pull.id, allDone: false });

      await logbook.skipTest(pull.id);
      expect(await progress()).toEqual({ nextTestId: plank.id, allDone: false });

      await logbook.logSet(plank.id, { kind: "timed", seconds: 60 }, at("09:20"));
      expect(await progress()).toEqual({ nextTestId: undefined, allDone: true });
      await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
      await logbook.sync();
      expect(uploader.uploaded[0].workoutExercises.map(({ slug }) => slug)).not.toContain("pull-up");
    });

    it("can still be done once skipped, and deleting that Set opens it again", async () => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bar, ...user }, at("09:00"));
      const { id } = pullOf(workout);
      await logbook.skipTest(id);
      await logbook.logSet(id, { kind: "bodyweight", reps: 2 }, at("09:05"));
      await expect(logbook.skipTest(id)).rejects.toThrow(LogbookError);
      await logbook.deleteSet(id, 0);
      expect(pullOf((await logbook.inProgress())!).skipped).toBeUndefined();
    });

    it("can be swapped once skipped", async () => {
      const { logbook } = setup();
      const workout = await logbook.startAssessment({ equipmentProfile: bar, ...user }, at("09:00"));
      const { id } = pullOf(workout);
      await logbook.skipTest(id);
      await logbook.swapTest(id, bar, []);
      expect(pullOf((await logbook.inProgress())!).skipped).toBeUndefined();
    });
  });

  it("finishes as a Pending Assessment Workout, without untouched tests", async () => {
    const { logbook, uploader } = setup();
    const { workoutExercises } = await logbook.startAssessment(
      { equipmentProfile: dumbbellsOnly, ...user },
      at("09:00"),
    );
    await logbook.logSet(workoutExercises[1].id, { kind: "external", kg: 14, reps: 5, rpe: 9 }, at("09:05"));

    const result = await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await logbook.sync();

    expect(result).toMatchObject({ status: "pending", workout: { assessment: "single" } });
    expect(uploader.uploaded[0]).toMatchObject({
      assessment: "single",
      workoutExercises: [{ slug: "dumbbell-floor-press", sets: [{ kg: 14, reps: 5, rpe: 9 }] }],
    });
  });

  // Story 11: started before #186, when they were two Workouts
  it("still logs, finishes and syncs an A or B in progress or pending", async () => {
    const storage = memoryStorage();
    const { logbook, uploader } = setup(storage);
    for (const assessment of ["A", "B"] as const) {
      const started = await logbook.startAssessment({ equipmentProfile: dumbbellsOnly, ...user }, at("09:00"));
      await storage.setItem("logbook:in-progress", JSON.stringify({ ...started, assessment }));
      expect(await logbook.inProgress()).toMatchObject({ assessment });
      const squat = { kind: "external", kg: 14, reps: 5, rpe: 9 } as const;
      await logbook.logSet(started.workoutExercises[0].id, squat, at("09:05"));
      await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    }
    await logbook.sync();

    expect(uploader.uploaded.map(({ assessment }) => assessment)).toEqual(["A", "B"]);
  });
});

describe("Logbook: Planned Workouts", () => {
  const PLAN_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
  const gobletSquat: PlannedExercise = { slug: "goblet-squat", sets: 3, target: { unit: "kg", kg: 20, reps: 8 } };
  const pushUp: PlannedExercise = { slug: "push-up", sets: 2, target: { unit: "reps", reps: 12 } };
  const plank: PlannedExercise = { slug: "plank", sets: 3, target: { unit: "seconds", seconds: 40 } };
  const plan = (...plannedExercises: PlannedExercise[]) => ({ id: PLAN_ID, plannedExercises });

  it("starts filled with the plan's Exercises in order, each with its target Sets and none logged", async () => {
    const { logbook } = setup();

    const workout = await logbook.startPlannedWorkout(plan(gobletSquat, plank), at("09:00"));

    expect(workout).toMatchObject({
      startedAt: "2026-10-24T09:00:00.000Z",
      plannedWorkoutId: PLAN_ID,
      workoutExercises: [
        { slug: "goblet-squat", loadType: "external", sets: [], planned: { sets: 3, target: gobletSquat.target } },
        { slug: "plank", loadType: "timed", sets: [], planned: { sets: 3, target: plank.target } },
      ],
    });
    expect(await logbook.inProgress()).toEqual(workout);
  });

  it("keeps on the Workout that its plan was built for the deload week, and drops it at Finish", async () => {
    const { logbook } = setup();

    await logbook.startPlannedWorkout({ ...plan(gobletSquat), deloadWeek: true }, at("09:00"));

    const started = await logbook.inProgress();
    expect(started?.deloadWeek).toBe(true);
    await logbook.logSet(started!.workoutExercises[0].id, { kind: "external", kg: 18, reps: 8 }, at("09:05"));
    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    expect((await logbook.pending())[0]).not.toHaveProperty("deloadWeek");
  });

  it("starts the day's Workout at the chosen Workout Length, linked to the whole plan", async () => {
    const { logbook } = setup();
    // 1500 s at Short: 480 s of goblet squat, 300 s of plank and 360 s of push-up leave 360 s, so 3 overhead press Sets
    const stored = plan(
      { ...gobletSquat, sets: 4 },
      { ...plank, sets: 4 },
      { ...pushUp, sets: 4 },
      { ...pushUp, slug: "dumbbell-overhead-press", sets: 4 },
    );
    const { plannedExercises } = daysWorkout(stored, { workoutLength: "short", noSupersets: true });

    const workout = await logbook.startPlannedWorkout({ id: PLAN_ID, plannedExercises }, at("09:00"));

    expect(workout.plannedWorkoutId).toBe(PLAN_ID);
    expect(workout.workoutExercises.map(({ slug, planned }) => [slug, planned?.sets])).toEqual([
      ["goblet-squat", 4],
      ["push-up", 4],
      ["dumbbell-overhead-press", 3],
      ["plank", 4],
    ]);
  });

  it("refuses to start while a Workout is in progress", async () => {
    const { logbook } = setup();
    await logbook.start(at("09:00"));

    await expect(logbook.startPlannedWorkout(plan(gobletSquat), at("09:05"))).rejects.toThrow(LogbookError);
  });

  it("starts a Recovery Workout: about 30 minutes of timed Sets, whatever the Length", async () => {
    const { logbook } = setup();

    const workout = await logbook.startRecoveryWorkout({ equipmentProfile: NO_EQUIPMENT, injuries: [] }, at("09:00"));

    expect(workout.plannedWorkoutId).toBeUndefined();
    expect(
      workout.workoutExercises.map(({ slug, loadType, sets, planned }) => [slug, loadType, sets, planned]),
    ).toEqual([
      ["walk", "timed", [], { sets: 1, target: { unit: "seconds", seconds: 1200 } }],
      ["hip-flexor-stretch", "timed", [], { sets: 2, target: { unit: "seconds", seconds: 45 } }],
      ["open-book", "timed", [], { sets: 2, target: { unit: "seconds", seconds: 45 } }],
      ["cat-cow", "timed", [], { sets: 2, target: { unit: "seconds", seconds: 45 } }],
      ["worlds-greatest-stretch", "timed", [], { sets: 2, target: { unit: "seconds", seconds: 45 } }],
    ]);
    expect(logbook.nextSetDraft(workout.workoutExercises[0])).toEqual({ kind: "timed", seconds: 1200 });
  });

  it("starts a Mobility Workout with the holds shown, with targets and linked to no plan", async () => {
    const { logbook } = setup(memoryStorage(), offline);
    const workout = await logbook.startMobilityWorkout(
      [
        { slug: "pigeon", sets: 1, target: { unit: "seconds", seconds: 45 } },
        { slug: "cat-cow", sets: 2, target: { unit: "seconds", seconds: 45 } },
      ],
      at("09:00"),
    );

    expect(workout.plannedWorkoutId).toBeUndefined();
    expect(workout.workoutExercises.map(({ slug, loadType, planned }) => [slug, loadType, planned])).toEqual([
      ["pigeon", "timed", { sets: 1, target: { unit: "seconds", seconds: 45 } }],
      ["cat-cow", "timed", { sets: 2, target: { unit: "seconds", seconds: 45 } }],
    ]);
    expect(logbook.nextSetDraft(workout.workoutExercises[0])).toEqual({ kind: "timed", seconds: 45 });
  });

  it("replaces a hold's Set when the guided flow repeats it, and resumes at the first not logged", async () => {
    const { logbook, storage } = setup(memoryStorage(), offline);
    const hold = { sets: 1, target: { unit: "seconds" as const, seconds: 45 } };
    const { workoutExercises } = await logbook.startMobilityWorkout(
      [
        { ...hold, slug: "cat-cow" },
        { ...hold, slug: "pigeon" },
      ],
      at("09:00"),
    );
    const catCow = workoutExercises[0]!.id;
    await logbook.logSet(catCow, { kind: "timed", seconds: 20 }, at("09:01"));

    const workout = (await logbook.inProgress())!;
    const course = backHold(workout, { skips: {} });
    const { replaces } = guidedPlace(workout, course);
    await logbook.editSet(catCow, replaces!, { kind: "timed", seconds: 45 });

    // As after the app was killed
    const reopened = (await setup(storage).logbook.inProgress())!;
    expect(reopened.workoutExercises[0]!.sets).toMatchObject([{ seconds: 45 }]);
    expect(guidedPlace(reopened, { skips: {} })).toMatchObject({ current: { slug: "pigeon" }, position: 2 });
    expect(guidedPlace(reopened, holdLogged(workout, course))).toMatchObject({ current: { slug: "pigeon" } });
  });

  it("starts a Recovery Workout with a hold the user's injuries rule out replaced", async () => {
    const { logbook } = setup();
    const options = { equipmentProfile: NO_EQUIPMENT, injuries: ["hip" as const] };
    const { workoutExercises } = await logbook.startRecoveryWorkout(options, at("09:00"));
    expect(workoutExercises[1]).toMatchObject({
      slug: "standing-quad-stretch",
      loadType: "timed",
      planned: { sets: 2, target: { unit: "seconds", seconds: 45 } },
    });
  });

  it("starts with no signal, with Previous Sets from Pending Workouts", async () => {
    const { logbook } = setup(memoryStorage(), offline);
    await finishPlank(logbook, "08:00");

    const workout = await logbook.startPlannedWorkout(plan(plank), at("09:00"));

    expect(workout.workoutExercises[0].previousSets?.sets).toEqual([
      { kind: "timed", seconds: 60, loggedAt: "2026-10-24T08:00:00.000Z" },
    ]);
  });

  it("uploads with its link through added, removed and swapped Exercises", async () => {
    const { logbook, uploader } = setup();
    const { workoutExercises } = await logbook.startPlannedWorkout(plan(gobletSquat, plank), at("09:00"));
    const [squat, plannedPlank] = workoutExercises;

    await logbook.removeWorkoutExercise(plannedPlank.id);
    const swapped = await logbook.addWorkoutExercise(exercise("side-plank"));
    const added = await logbook.addWorkoutExercise(exercise("push-up"));
    await logbook.moveWorkoutExercise(added.id, 0);
    await logbook.logSet(squat.id, { kind: "external", kg: 20, reps: 8 }, at("09:05"));
    await logbook.logSet(swapped.id, { kind: "timed", seconds: 30 }, at("09:10"));
    await logbook.logSet(added.id, { kind: "bodyweight", reps: 10 }, at("09:15"));
    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await logbook.sync();

    expect(uploader.uploaded).toHaveLength(1);
    expect(uploader.uploaded[0].plannedWorkoutId).toBe(PLAN_ID);
    expect(uploader.uploaded[0].workoutExercises.map(({ slug }) => slug)).toEqual([
      "push-up",
      "goblet-squat",
      "side-plank",
    ]);
  });

  it("keeps its link when a forgotten Workout finishes at its last Set", async () => {
    const { logbook } = setup();
    const { workoutExercises } = await logbook.startPlannedWorkout(plan(gobletSquat), at("09:00"));
    await logbook.logSet(workoutExercises[0].id, { kind: "external", kg: 20, reps: 8 }, at("09:05"));

    await logbook.finishAtLastSet();

    expect((await logbook.pending())[0].plannedWorkoutId).toBe(PLAN_ID);
  });

  describe("on an equipment choice", () => {
    const row: PlannedExercise = {
      slug: "one-arm-dumbbell-row",
      sets: 3,
      target: { unit: "kg", kg: 18, reps: 8 },
      alternatives: { bodyweight_only: [{ slug: "prone-ytw", target: { unit: "reps", reps: 15 } }] },
    };

    it("starts the Alternative Exercise, linked to the plan, and leaves the plan as it was", async () => {
      const { logbook } = setup();
      const stored = plan(row);
      const { plannedExercises } = daysWorkout(stored, { workoutLength: "long", equipment: "bodyweight_only" });

      const workout = await logbook.startPlannedWorkout({ id: PLAN_ID, plannedExercises }, at("09:00"));

      expect(workout.plannedWorkoutId).toBe(PLAN_ID);
      expect(workout.workoutExercises.map(({ slug, loadType, planned }) => [slug, loadType, planned])).toEqual([
        ["prone-ytw", "bodyweight", { sets: 3, target: { unit: "reps", reps: 15 } }],
      ]);
      expect(stored).toEqual(plan(row));
    });

    it("counts done Sets in the Week Ledger under the Exercise actually done", async () => {
      const { logbook, uploader } = setup();
      const { plannedExercises } = daysWorkout(plan(row), { workoutLength: "long", equipment: "bodyweight_only" });
      const { workoutExercises } = await logbook.startPlannedWorkout({ id: PLAN_ID, plannedExercises }, at("09:00"));
      await logbook.logSet(workoutExercises[0].id, { kind: "bodyweight", reps: 15 }, at("09:05"));
      await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
      await logbook.sync();

      const [workout] = uploader.uploaded;
      expect(workout.plannedWorkoutId).toBe(PLAN_ID);
      // prone-ytw's primary Muscles, each with one Set. The row it replaced would have credited lats instead
      const ledger = weekLedger([workout], { monday: mondayOf(new Date(workout.startedAt), "UTC"), timeZone: "UTC" });
      expect(ledger).toMatchObject({ rear_delts: 1, upper_back: 1 });
      expect(ledger).not.toHaveProperty("lats");
    });
  });

  it("uploads what was logged, not what was planned", async () => {
    const { logbook, uploader } = setup();
    const { workoutExercises } = await logbook.startPlannedWorkout(plan(gobletSquat, plank), at("09:00"));
    await logbook.logSet(workoutExercises[0].id, { kind: "external", kg: 17.5, reps: 8 }, at("09:05"));

    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await logbook.sync();

    expect(uploader.uploaded[0].workoutExercises).toEqual([
      {
        slug: "goblet-squat",
        loadType: "external",
        sets: [{ kind: "external", kg: 17.5, reps: 8, loggedAt: "2026-10-24T09:05:00.000Z" }],
      },
    ]);
  });

  it("leaves a Manual Workout with no link", async () => {
    const { logbook, uploader } = setup();
    await finishPlank(logbook, "09:00");
    await logbook.sync();

    expect(uploader.uploaded[0]).not.toHaveProperty("plannedWorkoutId");
  });

  it("logs an Exercise the phone's library doesn't know yet", async () => {
    const { logbook } = setup();
    const unknown: PlannedExercise = { slug: "added-in-a-later-version", sets: 3, target: { unit: "reps", reps: 10 } };

    const { workoutExercises } = await logbook.startPlannedWorkout(plan(unknown), at("09:00"));
    await logbook.logSet(workoutExercises[0].id, { kind: "bodyweight", reps: 10 }, at("09:05"));

    expect(workoutExercises[0].loadType).toBe("bodyweight");
  });

  describe("the first Set's draft", () => {
    const draftFor = async (plannedExercise: PlannedExercise) => {
      const { logbook } = setup();
      const { workoutExercises } = await logbook.startPlannedWorkout(plan(plannedExercise), at("09:00"));
      return logbook.nextSetDraft(workoutExercises[0]);
    };

    it("starts from the target", async () => {
      expect(await draftFor(gobletSquat)).toEqual({ kind: "external", kg: 20, reps: 8 });
      expect(await draftFor(pushUp)).toEqual({ kind: "bodyweight", reps: 12 });
      expect(await draftFor(plank)).toEqual({ kind: "timed", seconds: 40 });
    });

    it("keeps a load as its kg, as a 25 lb dumbbell is on no kg step", async () => {
      const target = { unit: "kg", kg: 11.33980925, reps: 8 } as const;
      expect(await draftFor({ ...gobletSquat, target })).toEqual({ kind: "external", kg: 11.33980925, reps: 8 });
    });

    it("gives a band level no weight to start from, on an Exercise that logs kg", async () => {
      const target = { unit: "band", level: "medium", reps: 12 } as const;
      expect(await draftFor({ slug: "dumbbell-lateral-raise", sets: 3, target })).toBeNull();
    });

    it("gives reps to an Exercise that logs reps, whatever band it's done with", async () => {
      const target = { unit: "band", level: "light", reps: 12 } as const;
      expect(await draftFor({ ...pushUp, target })).toEqual({ kind: "bodyweight", reps: 12 });
    });

    it("follows the last Set once one is logged, so a lighter load carries on", async () => {
      const { logbook } = setup();
      const { workoutExercises } = await logbook.startPlannedWorkout(plan(gobletSquat), at("09:00"));
      const lighter = await logbook.logSet(
        workoutExercises[0].id,
        { kind: "external", kg: 17.5, reps: 8 },
        at("09:05"),
      );

      expect(logbook.nextSetDraft(lighter)).toEqual({ kind: "external", kg: 17.5, reps: 8 });
    });

    it("starts empty on an Exercise added to the Workout", async () => {
      const { logbook } = setup();
      await logbook.startPlannedWorkout(plan(gobletSquat), at("09:00"));
      const added = await logbook.addWorkoutExercise(exercise("push-up"));

      expect(logbook.nextSetDraft(added)).toBeNull();
    });
  });

  describe("supersets", () => {
    const bench: PlannedExercise = { slug: "dumbbell-bench-press", sets: 3, target: { unit: "kg", kg: 20, reps: 8 } };
    const row: PlannedExercise = { slug: "inverted-row", sets: 3, target: { unit: "reps", reps: 10 } };
    // At Quick the press and row pair, and the squat goes alone
    const paired = () => daysWorkout(plan(bench, row, gobletSquat), { workoutLength: "quick" }).plannedExercises;

    it("starts a pair linked both ways by Workout Exercise", async () => {
      const { logbook } = setup();

      const { workoutExercises } = await logbook.startPlannedWorkout(
        { id: PLAN_ID, plannedExercises: paired() },
        at("09:00"),
      );

      const [press, inverted, squat] = workoutExercises;
      expect(press?.planned?.supersetWith).toBe(inverted?.id);
      expect(inverted?.planned?.supersetWith).toBe(press?.id);
      expect(squat?.planned).not.toHaveProperty("supersetWith");
    });

    // Check S2: a 1-Set chin-up with 3 Sets of lateral raise, logged as the logging screen does, which starts the
    // rest from the stored Workout straight after each Set
    it("rests the lateral raise's own 45 s once the 1-Set chin-up is done", async () => {
      const { logbook } = setup();
      // As daysWorkout gives them, each naming its partner
      const plannedExercises = [
        {
          slug: "chin-up",
          sets: 1,
          target: { unit: "reps" as const, reps: 8 },
          supersetWith: "dumbbell-lateral-raise",
        },
        {
          slug: "dumbbell-lateral-raise",
          sets: 3,
          target: { unit: "kg" as const, kg: 6, reps: 12 },
          supersetWith: "chin-up",
        },
      ];
      const { workoutExercises } = await logbook.startPlannedWorkout({ id: PLAN_ID, plannedExercises }, at("09:00"));
      const [chinUp, raise] = workoutExercises;
      const restAfter = async (id: string, values: SetValues, now: Date) => {
        await logbook.logSet(id, values, now);
        const logged = await logbook.inProgress();
        const rest = logged && restAfterSet(logged, id, now);
        return rest && (rest.endsAt - now.getTime()) / 1000;
      };
      const raiseSet: SetValues = { kind: "external", kg: 6, reps: 12 };

      expect(await restAfter(chinUp!.id, { kind: "bodyweight", reps: 8 }, at("09:05"))).toBeNull();
      expect(await restAfter(raise!.id, raiseSet, at("09:06"))).toBe(90);
      expect(await restAfter(raise!.id, raiseSet, at("09:08"))).toBe(45);
      // The Workout's last planned Set (#180), then one past it
      expect(await restAfter(raise!.id, raiseSet, at("09:10"))).toBeNull();
      expect(await restAfter(raise!.id, raiseSet, at("09:12"))).toBe(45);
    });

    it("logs each Set under its own Exercise, and uploads no sign of the pair", async () => {
      const { logbook, uploader } = setup();
      const { workoutExercises } = await logbook.startPlannedWorkout(
        { id: PLAN_ID, plannedExercises: paired() },
        at("09:00"),
      );
      const [press, inverted] = workoutExercises;
      await logbook.logSet(press!.id, { kind: "external", kg: 20, reps: 8 }, at("09:05"));
      await logbook.logSet(inverted!.id, { kind: "bodyweight", reps: 10 }, at("09:06"));
      await logbook.logSet(press!.id, { kind: "external", kg: 20, reps: 8 }, at("09:08"));

      await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
      await logbook.sync();

      expect(uploader.uploaded[0]?.workoutExercises).toEqual([
        {
          slug: "dumbbell-bench-press",
          loadType: "external",
          sets: [
            { kind: "external", kg: 20, reps: 8, loggedAt: "2026-10-24T09:05:00.000Z" },
            { kind: "external", kg: 20, reps: 8, loggedAt: "2026-10-24T09:08:00.000Z" },
          ],
        },
        {
          slug: "inverted-row",
          loadType: "bodyweight",
          sets: [{ kind: "bodyweight", reps: 10, loggedAt: "2026-10-24T09:06:00.000Z" }],
        },
      ]);
    });
  });
});

describe("Logbook: the next load for the kg stepper", () => {
  const home: EquipmentProfile = {
    id: "home",
    name: "Home",
    location: "home",
    isPrimary: true,
    tags: ["dumbbells"],
    loads: { dumbbells: { kind: "fixed", weightsKg: [8, 10, 12.5, 16, 20] } },
  };

  it("steps through the dumbbells the primary Equipment Profile has", () => {
    const { logbook } = setup();

    expect(logbook.nextLoadKg("goblet-squat", 12.5, 1, home)).toBe(16);
    expect(logbook.nextLoadKg("goblet-squat", 12.5, -1, home)).toBe(10);
  });

  it("steps through the same dumbbells in an Assessment Workout's test", async () => {
    const { logbook } = setup();
    const workout = await logbook.startAssessment(
      { equipmentProfile: home, injuries: [], bodyProfile: { weightKg: 80, gender: "male" } },
      at("09:00"),
    );
    const test = workout.workoutExercises[0].slug;

    expect(test).toBe("goblet-squat");
    expect(logbook.nextLoadKg(test, 10, 1, home)).toBe(12.5);
    expect(logbook.nextLoadKg(test, 10, -1, home)).toBe(8);
  });

  it("steps through bar plus plate pairs", () => {
    const { logbook } = setup();
    const gym: EquipmentProfile = {
      ...home,
      tags: ["barbell", "plates", "squat_rack"],
      loads: { barbell: { barKg: 20, platesKg: [5, 10] } },
    };

    // A pair of 5s, a pair of 10s, then a 10 and a 5 each side
    expect(logbook.nextLoadKg("back-squat", 20, 1, gym)).toBe(30);
    expect(logbook.nextLoadKg("back-squat", 30, 1, gym)).toBe(40);
    expect(logbook.nextLoadKg("back-squat", 50, -1, gym)).toBe(40);
  });

  it("goes from a typed value to the nearest load below or above it", () => {
    const { logbook } = setup();

    expect(logbook.nextLoadKg("goblet-squat", 13.25, 1, home)).toBe(16);
    expect(logbook.nextLoadKg("goblet-squat", 13.25, -1, home)).toBe(12.5);
  });

  it("stays put at the heaviest load and at the lightest", () => {
    const { logbook } = setup();

    expect(logbook.nextLoadKg("goblet-squat", 20, 1, home)).toBe(20);
    expect(logbook.nextLoadKg("goblet-squat", 8, -1, home)).toBe(8);
  });

  it("steps a kettlebell Exercise through the kettlebells from a load a dumbbell also has (#149)", () => {
    const { logbook } = setup();
    const fullGym = builtInEquipment("full_gym", "kg");

    expect(logbook.nextLoadKg("kettlebell-swing", 20, 1, fullGym)).toBe(24);
    expect(logbook.nextLoadKg("renegade-row", 20, 1, fullGym)).toBe(22.5);
  });

  it("steps by 2 kg, never below 0, when the primary Equipment Profile has no loads for the Exercise", () => {
    const { logbook } = setup();
    const bodyweightOnly: EquipmentProfile = { ...home, tags: [], loads: {} };

    expect(logbook.nextLoadKg("goblet-squat", 12.5, 1, bodyweightOnly)).toBe(14.5);
    expect(logbook.nextLoadKg("goblet-squat", 12.5, -1, undefined)).toBe(10.5);
    expect(logbook.nextLoadKg("not-in-the-library", 1, -1, home)).toBe(0);
  });
});

describe("the Planned Workout on the phone", () => {
  const FIRST = "3b241101-e2bb-4255-8caf-4136c566a962";
  const NEXT = "9c858901-8a57-4791-81fe-4c455b099bc9";

  const squatPlan = (id: string, more: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
    id,
    status: "current",
    weekStart: "2026-10-19",
    createdAt: "2026-10-24T08:00:00.000Z",
    plannedExercises: [{ slug: "goblet-squat", sets: 3, target: { unit: "kg", kg: 20, reps: 8 } }],
    ...more,
  });

  // The server's current plan, which a test can change between asks
  const fakeServer = (plannedWorkout: PlannedWorkout | null = null) => ({
    plannedWorkout,
    async current() {
      return this.plannedWorkout;
    },
  });

  const noSignal: PlannedWorkoutSource = {
    current: async () => {
      throw new Error("Network request failed");
    },
  };

  // A Logbook over the storage a plan arrived in, on a phone that has since lost its signal
  async function offlineWithPlan(storage = memoryStorage()) {
    await setup(storage, fakePreviousSets(), fakeServer(squatPlan(FIRST))).logbook.refreshPlannedWorkout();
    return setup(storage, offline, noSignal);
  }

  it("has nothing until a plan arrives", async () => {
    expect(await setup().logbook.plannedWorkout()).toEqual({ plannedWorkout: null, stale: false });
  });

  it("keeps the latest plan for a Logbook rebuilt with no signal", async () => {
    const { logbook } = await offlineWithPlan();

    expect(await logbook.plannedWorkout()).toEqual({ plannedWorkout: squatPlan(FIRST), stale: false });
  });

  it("keeps its copy when asking for a plan fails", async () => {
    const { logbook } = await offlineWithPlan();

    await expect(logbook.refreshPlannedWorkout()).rejects.toThrow("Network request failed");

    expect((await logbook.plannedWorkout()).plannedWorkout?.id).toBe(FIRST);
  });

  it("drops its copy when the server has no plan", async () => {
    const server = fakeServer(squatPlan(FIRST));
    const { logbook } = setup(memoryStorage(), fakePreviousSets(), server);
    await logbook.refreshPlannedWorkout();

    server.plannedWorkout = null;

    expect(await logbook.refreshPlannedWorkout()).toEqual({ plannedWorkout: null, stale: false });
  });

  it("treats a copy this version of the app can't read as no plan, so the phone asks again", async () => {
    const storage = memoryStorage();
    await storage.setItem("logbook:planned-workout", JSON.stringify({ plannedWorkout: { id: "older-shape" } }));

    expect(await setup(storage).logbook.plannedWorkout()).toEqual({ plannedWorkout: null, stale: false });
  });

  describe("with Alternative Exercises and a cue", () => {
    const row: PlannedExercise = {
      slug: "one-arm-dumbbell-row",
      sets: 3,
      target: { unit: "kg", kg: 18, reps: 8 },
      alternatives: {
        full_gym: [{ slug: "one-arm-dumbbell-row", target: { unit: "kg", kg: 20, reps: 8 } }],
        bodyweight_only: [
          { slug: "prone-ytw", target: { unit: "reps", reps: 15 } },
          { slug: "inverted-row", target: { unit: "reps", reps: 12 } },
        ],
      },
    };
    // Drops on Bodyweight only, which an empty list has to say
    const benchPress: PlannedExercise = {
      slug: "barbell-bench-press",
      sets: 3,
      target: { unit: "kg", kg: 60, reps: 8 },
      alternatives: {
        full_gym: [{ slug: "barbell-bench-press", target: { unit: "kg", kg: 60, reps: 8 } }],
        bodyweight_only: [],
      },
    };
    const athleticPlan = squatPlan(FIRST, {
      plannedExercises: [row, benchPress],
      cue: "Lift as fast as you can on the way up",
    });

    async function offlineWithAthleticPlan() {
      const storage = memoryStorage();
      await setup(storage, fakePreviousSets(), fakeServer(athleticPlan)).logbook.refreshPlannedWorkout();
      return setup(storage, offline, noSignal);
    }

    it("keeps them for a Logbook rebuilt with no signal", async () => {
      const { logbook } = await offlineWithAthleticPlan();

      expect((await logbook.plannedWorkout()).plannedWorkout).toEqual(athleticPlan);
    });

    it("offers the equipment choices from the copy and starts one with no signal", async () => {
      const { logbook } = await offlineWithAthleticPlan();
      const copy = (await logbook.plannedWorkout()).plannedWorkout!;

      expect(equipmentChoices(copy)).toEqual(["bodyweight_only"]);

      const { plannedExercises, dropped } = daysWorkout(copy, { workoutLength: "long", equipment: "bodyweight_only" });
      const workout = await logbook.startPlannedWorkout({ id: copy.id, plannedExercises }, at("09:00"));

      expect(dropped).toEqual(["barbell-bench-press"]);
      expect(workout.plannedWorkoutId).toBe(FIRST);
      expect(workout.workoutExercises.map(({ slug, planned }) => [slug, planned])).toEqual([
        ["prone-ytw", { sets: 3, target: { unit: "reps", reps: 15 } }],
      ]);
    });

    it("gives a picked Alternative Exercise from the copy with no signal", async () => {
      const { logbook } = await offlineWithAthleticPlan();
      const copy = (await logbook.plannedWorkout()).plannedWorkout!;

      const { plannedExercises } = daysWorkout(copy, {
        workoutLength: "long",
        equipment: "bodyweight_only",
        alternativePicks: { "one-arm-dumbbell-row": "inverted-row" },
      });

      expect(plannedExercises.map(({ slug }) => slug)).toEqual(["inverted-row"]);
    });
  });

  it("starts the kept plan with no signal, linked to it", async () => {
    const { logbook } = await offlineWithPlan();
    const { plannedWorkout } = await logbook.plannedWorkout();

    const workout = await logbook.startPlannedWorkout(plannedWorkout!, at("09:00"));

    expect(workout.plannedWorkoutId).toBe(FIRST);
    expect(workout.workoutExercises.map(({ slug }) => slug)).toEqual(["goblet-squat"]);
  });

  describe("over a Recovery Workout", () => {
    // Logs every Set the Recovery Workout plans, at its targets, and finishes
    async function finishRecovery(logbook: ReturnType<typeof setup>["logbook"]) {
      const { workoutExercises } = await logbook.startRecoveryWorkout(
        { equipmentProfile: NO_EQUIPMENT, injuries: [] },
        at("09:00"),
      );
      for (const { id, planned } of workoutExercises) {
        for (let i = 0; i < planned!.sets; i++) {
          await logbook.logSet(
            id,
            { kind: "timed", seconds: (planned!.target as { seconds: number }).seconds },
            at("09:10"),
          );
        }
      }
      const result = await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
      if (result.status !== "pending") throw new Error("Expected a Pending Workout");
      return result.workout;
    }

    it("starts and logs with no signal, linked to no plan, and keeps the plan current", async () => {
      const { logbook } = await offlineWithPlan();

      const workout = await finishRecovery(logbook);

      expect(workout.plannedWorkoutId).toBeUndefined();
      expect(workout.workoutExercises.map(({ slug, sets }) => [slug, sets.length])).toEqual([
        ["walk", 1],
        ["hip-flexor-stretch", 2],
        ["open-book", 2],
        ["cat-cow", 2],
        ["worlds-greatest-stretch", 2],
      ]);
      expect(await logbook.pending()).toEqual([workout]);
      expect(await logbook.plannedWorkout()).toEqual({ plannedWorkout: squatPlan(FIRST), stale: false });
    });

    it("keeps the plan current after a Mobility Workout", async () => {
      const { logbook } = await offlineWithPlan();
      const { workoutExercises } = await logbook.startMobilityWorkout(
        [{ slug: "pigeon", sets: 1, target: { unit: "seconds", seconds: 45 } }],
        at("09:00"),
      );
      await logbook.logSet(workoutExercises[0].id, { kind: "timed", seconds: 45 }, at("09:02"));
      await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:10"), now: at("09:10") });

      expect(await logbook.plannedWorkout()).toMatchObject({ plannedWorkout: { id: FIRST }, stale: false });
    });

    it("leaves the plan current once it's uploaded", async () => {
      const { logbook, uploader } = setup(memoryStorage(), fakePreviousSets(), fakeServer(squatPlan(FIRST)));
      await logbook.refreshPlannedWorkout();
      await finishRecovery(logbook);

      await logbook.sync();

      expect(uploader.uploaded).toHaveLength(1);
      expect(await logbook.plannedWorkout()).toEqual({ plannedWorkout: squatPlan(FIRST), stale: false });
    });
  });

  it("is stale once a Workout finished offline is Pending", async () => {
    const { logbook } = await offlineWithPlan();

    await finishPlank(logbook, "09:00");

    expect(await logbook.plannedWorkout()).toMatchObject({ plannedWorkout: { id: FIRST }, stale: true });
  });

  it("isn't stale over a Workout still in progress", async () => {
    const { logbook } = await offlineWithPlan();

    await logbook.start(at("09:00"));

    expect((await logbook.plannedWorkout()).stale).toBe(false);
  });

  it("has nothing to be stale without a plan", async () => {
    const { logbook } = setup(memoryStorage(), offline);

    await finishPlank(logbook, "09:00");

    expect(await logbook.plannedWorkout()).toEqual({ plannedWorkout: null, stale: false });
  });

  it("stays stale after the upload until the next plan arrives", async () => {
    const server = fakeServer(squatPlan(FIRST));
    const { logbook } = setup(memoryStorage(), fakePreviousSets(), server);
    await logbook.refreshPlannedWorkout();
    await finishPlank(logbook, "09:00");

    await logbook.sync();
    expect((await logbook.plannedWorkout()).stale).toBe(true);

    server.plannedWorkout = squatPlan(NEXT);
    expect(await logbook.refreshPlannedWorkout()).toEqual({ plannedWorkout: squatPlan(NEXT), stale: false });
  });

  it("stays stale across a restart between the upload and the next plan", async () => {
    const storage = memoryStorage();
    const { logbook } = setup(storage, fakePreviousSets(), fakeServer(squatPlan(FIRST)));
    await logbook.refreshPlannedWorkout();
    await finishPlank(logbook, "09:00");
    await logbook.sync();

    const { logbook: restarted } = setup(storage, offline, noSignal);

    expect((await restarted.plannedWorkout()).stale).toBe(true);
  });

  it("stays stale when a plan arrives while a Workout is still Pending", async () => {
    const { logbook } = setup(memoryStorage(), fakePreviousSets(), fakeServer(squatPlan(FIRST)));
    await finishPlank(logbook, "09:00");

    expect(await logbook.refreshPlannedWorkout()).toMatchObject({ plannedWorkout: { id: FIRST }, stale: true });
  });

  describe("an answer from before an upload", () => {
    function slowServer() {
      const answers: ((plan: PlannedWorkout) => void)[] = [];
      const rejections: ((error: Error) => void)[] = [];
      const server: PlannedWorkoutSource = {
        current: () =>
          new Promise((resolve, reject) => {
            answers.push(resolve);
            rejections.push(reject);
          }),
      };
      return { server, answers, rejections };
    }
    const asked = (asks: unknown[], count: number) => vi.waitFor(() => expect(asks).toHaveLength(count));

    it("isn't taken for the next plan: the phone asks again", async () => {
      const { server, answers } = slowServer();
      const { logbook } = setup(memoryStorage(), fakePreviousSets(), server);
      await finishPlank(logbook, "09:00");

      const refreshed = logbook.refreshPlannedWorkout();
      await logbook.sync();
      answers[0](squatPlan(FIRST));
      await asked(answers, 2);
      answers[1](squatPlan(NEXT));

      expect(await refreshed).toEqual({ plannedWorkout: squatPlan(NEXT), stale: false });
    });

    it("leaves the phone waiting when asking again fails", async () => {
      const { server, answers, rejections } = slowServer();
      const { logbook } = setup(memoryStorage(), fakePreviousSets(), server);
      await logbook.startPlannedWorkout(squatPlan(FIRST), at("08:00")).catch(() => {});
      await logbook.discard().catch(() => {});
      await finishPlank(logbook, "09:00");

      const refreshed = logbook.refreshPlannedWorkout();
      await logbook.sync();
      answers[0](squatPlan(FIRST));
      await asked(rejections, 2);
      rejections[1](new Error("no signal"));

      await expect(refreshed).rejects.toThrow("no signal");
    });
  });

  it("isn't stale once the only Pending Workout is deleted", async () => {
    const { logbook } = await offlineWithPlan();
    const workout = await finishPlank(logbook, "09:00");

    await logbook.deletePending(workout.id);

    expect((await logbook.plannedWorkout()).stale).toBe(false);
  });

  it("brings back the same plan when a Workout started from it is discarded", async () => {
    const { logbook } = await offlineWithPlan();
    await logbook.startPlannedWorkout(squatPlan(FIRST), at("09:00"));

    await logbook.discard();

    expect(await logbook.plannedWorkout()).toEqual({ plannedWorkout: squatPlan(FIRST), stale: false });
  });

  it("leaves a started Workout alone when the plan is rebuilt, and shows the new plan after a discard", async () => {
    const server = fakeServer(squatPlan(FIRST));
    const { logbook } = setup(memoryStorage(), fakePreviousSets(), server);
    await logbook.refreshPlannedWorkout();
    const started = await logbook.startPlannedWorkout(squatPlan(FIRST), at("09:00"));

    server.plannedWorkout = squatPlan(NEXT, {
      plannedExercises: [{ slug: "plank", sets: 2, target: { unit: "seconds", seconds: 40 } }],
    });
    await logbook.refreshPlannedWorkout();

    expect(await logbook.inProgress()).toEqual(started);
    await logbook.discard();
    expect((await logbook.plannedWorkout()).plannedWorkout?.id).toBe(NEXT);
  });

  it("keeps the link to a plan replaced while its Workout ran", async () => {
    const server = fakeServer(squatPlan(FIRST));
    const { logbook, uploader } = setup(memoryStorage(), fakePreviousSets(), server);
    await logbook.refreshPlannedWorkout();
    const { workoutExercises } = await logbook.startPlannedWorkout(squatPlan(FIRST), at("09:00"));
    server.plannedWorkout = squatPlan(NEXT);
    await logbook.refreshPlannedWorkout();
    await logbook.logSet(workoutExercises[0].id, { kind: "external", kg: 20, reps: 8 }, at("09:05"));

    await logbook.finish({ startedAt: at("09:00"), endedAt: at("09:30"), now: at("09:30") });
    await logbook.sync();

    expect(uploader.uploaded[0].plannedWorkoutId).toBe(FIRST);
  });

  it("forgets the plan on sign-out", async () => {
    const { logbook } = await offlineWithPlan();

    await logbook.clear();

    expect(await logbook.plannedWorkout()).toEqual({ plannedWorkout: null, stale: false });
  });
});

// PRs found at upload (#130, spec #119 stories 78 and 79): the phone keeps those it hasn't shown, for a note on Today
describe("Logbook: PRs from an upload", () => {
  const pr: Pr = { slug: "plank", measure: "seconds", best: 60, previous: 45 };

  it("keeps the PRs an upload finds, with their Workout, until they're seen", async () => {
    const { logbook, uploader } = setup();
    uploader.upload = async () => [pr];
    const finished = await finishPlank(logbook, "09:00");

    await logbook.sync();

    expect(await logbook.unseenPrs()).toEqual([{ workoutId: finished.id, startedAt: finished.startedAt, prs: [pr] }]);
    await logbook.markPrsSeen([finished.id]);
    expect(await logbook.unseenPrs()).toEqual([]);
  });

  it("keeps nothing for an upload with no PRs", async () => {
    const { logbook, uploader } = setup();
    uploader.upload = async () => [];
    await finishPlank(logbook, "09:00");

    await logbook.sync();

    expect(await logbook.unseenPrs()).toEqual([]);
  });

  it("keeps unseen PRs through a restart, and forgets them on signing out", async () => {
    const storage = memoryStorage();
    const { logbook, uploader } = setup(storage);
    uploader.upload = async () => [pr];
    await finishPlank(logbook, "09:00");
    await logbook.sync();

    const rebuilt = setup(storage);
    expect(await rebuilt.logbook.unseenPrs()).toHaveLength(1);
    await rebuilt.logbook.clear();
    expect(await rebuilt.logbook.unseenPrs()).toEqual([]);
  });
});
