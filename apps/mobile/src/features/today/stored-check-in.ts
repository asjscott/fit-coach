import { readStoredCopy, type DeviceStorage } from "@fit/engines";
import { CheckIn } from "@fit/shared";
import { z } from "zod";
import { onComingToFront } from "../workouts/coming-to-front";
import type { AppStateEvents } from "../workouts/finish-celebration";
import { localDateText } from "../workouts/local-date-time";

const KEY = "today.checkIn";

const StoredCheckIn = CheckIn.extend({ date: z.string() });

// Today's check-in, kept on the phone by the local date it was made on, so it lasts the day and nothing more. Readiness
// reads only this copy, so it works offline. The upload is the Logbook's queue (Logbook.queueCheckIn)
export function createStoredCheckIn(storage: DeviceStorage) {
  // How many check-ins this copy has kept, so a read from before the latest is dropped
  let kept = 0;
  const read = async (now: Date): Promise<CheckIn | null> => {
    const stored = await readStoredCopy(storage, KEY, StoredCheckIn);
    if (stored?.date !== localDateText(now)) return null;
    const { sleep, energy, soreness } = stored;
    return { sleep, energy, soreness };
  };
  return {
    read,
    // Reads it now and again each time the app comes to the front, so an app left open overnight drops yesterday's
    // (#243). A read that fails is null. A read still going when the user checks in, or when stopped, is dropped
    follow: (appState: AppStateEvents, now: () => Date, show: (checkIn: CheckIn | null) => void): (() => void) => {
      let stopped = false;
      const readNow = () => {
        const keptBefore = kept;
        const shown = (checkIn: CheckIn | null) => {
          if (!stopped && kept === keptBefore) show(checkIn);
        };
        read(now()).then(shown, () => shown(null));
      };
      readNow();
      const stopListening = onComingToFront(appState, readNow);
      return () => {
        stopped = true;
        stopListening();
      };
    },
    keep: (checkIn: CheckIn, now: Date) => {
      kept++;
      return storage.setItem(KEY, JSON.stringify({ ...checkIn, date: localDateText(now) }));
    },
  };
}
