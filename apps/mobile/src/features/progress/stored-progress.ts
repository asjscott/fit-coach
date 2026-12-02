import { deviceStorage } from "@/features/workouts/device-storage";
import { createProgressCache } from "./progress-cache";
import { createStoredProgressView } from "./stored-progress-view";

// The phone's copies of Progress's charts, forgotten on sign-out (current-user-provider.tsx)
export const progressCache = createProgressCache(deviceStorage);

// Which half of the Progress tab was last chosen
export const storedProgressView = createStoredProgressView(deviceStorage);
