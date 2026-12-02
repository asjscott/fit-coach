import { readStoredCopy, type DeviceStorage } from "@fit/engines";
import { z } from "zod";

const PREFIX = "progress.";
// The names of the copies kept, so sign-out can find them all: storage can't list its keys
const NAMES_KEY = "progress-cache.names";

// The last response each Progress chart loaded, kept on the phone so the tab shows it offline (spec #214 story 8). A copy
// is named for its chart, such as "weight" or "strength.<slug>", under the key "progress.<name>"
export function createProgressCache(storage: DeviceStorage) {
  // One write at a time, so two charts keeping at once can't each drop the other's name
  let queue: Promise<unknown> = Promise.resolve();
  const serially = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };

  const readNames = async () => (await readStoredCopy(storage, NAMES_KEY, z.array(z.string()))) ?? [];

  return {
    // One chart's copy: null until one is kept, or when this version of the app can't read it
    copy<T>(name: string, schema: z.ZodType<T>) {
      return {
        read: () => readStoredCopy(storage, PREFIX + name, schema),
        keep: (response: T) =>
          serially(async () => {
            const names = await readNames();
            if (!names.includes(name)) await storage.setItem(NAMES_KEY, JSON.stringify([...names, name]));
            await storage.setItem(PREFIX + name, JSON.stringify(response));
          }),
      };
    },
    // Every copy, on sign-out, so one user's charts never show to the next on a shared phone
    forgetAll: () =>
      serially(async () => {
        for (const name of await readNames()) await storage.removeItem(PREFIX + name);
        await storage.removeItem(NAMES_KEY);
      }),
  };
}

export type ProgressCache = ReturnType<typeof createProgressCache>;
