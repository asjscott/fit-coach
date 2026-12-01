import { readStoredCopy, type DeviceStorage } from "@fit/engines";
import { z } from "zod";

// The two halves of the Progress tab
export const ProgressTabView = z.enum(["progress", "history"]);
export type ProgressTabView = z.infer<typeof ProgressTabView>;

const KEY = "progress-tab.view";

// The view last chosen on the Progress tab, kept on the phone so the tab opens where it was left. Progress until the
// user chooses (spec #214 stories 3 and 4)
export function createStoredProgressView(storage: DeviceStorage) {
  return {
    read: async (): Promise<ProgressTabView> => (await readStoredCopy(storage, KEY, ProgressTabView)) ?? "progress",
    keep: (view: ProgressTabView) => storage.setItem(KEY, JSON.stringify(view)),
  };
}
