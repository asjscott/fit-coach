import { useAuth } from "@clerk/expo";
import {
  DEFAULT_WEIGHT_UNIT,
  User,
  type EquipmentProfileInput,
  type UserUpdate,
  type WeighInUpload,
} from "@fit/shared";
import { getCalendars } from "expo-localization";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { ApiError, useApi } from "@/api";
import { onComingToFront } from "@/features/workouts/coming-to-front";
import { progressCache } from "@/features/progress/stored-progress";
import { deviceStorage } from "@/features/workouts/device-storage";
import { errorMessage } from "@/utils/error-message";
import { useSendTimeZone } from "./hooks/use-send-time-zone";
import { createStoredUser } from "./stored-user";

type CurrentUserContextValue = {
  // null until loaded, and while signed out
  user: User | null;
  error: string | null;
  refresh: () => Promise<void>;
  updateUser: (update: UserUpdate) => Promise<User>;
  // Creates a profile without an id, or updates the one with this id
  saveEquipmentProfile: (input: EquipmentProfileInput, id?: string) => Promise<User>;
  // Keeps the day's Weigh-in, replacing any it has; the user that comes back has the profile's weight following it
  // signal aborting stops waiting and leaves the user as the phone had it (closing Log weight while it saves). If the
  // server got the Weigh-in all the same, it shows the next time the user loads
  logWeighIn: (date: string, upload: WeighInUpload, signal?: AbortSignal) => Promise<User>;
};

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

const storedUser = createStoredUser(deviceStorage);

// Loads the signed-in user's record once and shares it with every screen, starting from the copy on the phone so the
// app opens with no signal
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const { isSignedIn } = useAuth();
  const api = useApi();
  const [user, setUserOnly] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setUser = useCallback((loaded: User) => {
    setUserOnly(loaded);
    storedUser.keep(loaded).catch(() => {});
  }, []);

  // First sign-in has no record yet, so create it
  const fetchOrCreateUser = useCallback(async () => {
    try {
      return await api("/user");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return api("/users", { method: "POST" });
      throw err;
    }
  }, [api]);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setUser(User.parse(await fetchOrCreateUser()));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [fetchOrCreateUser, setUser]);

  useEffect(() => {
    if (isSignedIn) {
      // The server's answer can get here first, and wins
      storedUser.read().then(
        (stored) => setUserOnly((loaded) => loaded ?? stored),
        () => {},
      );
      refresh();
    } else {
      setUserOnly(null);
      setError(null);
      // Undefined is Clerk still loading, when the user may yet turn out to be signed in. Progress's charts go too, so
      // the next user of a shared phone never sees them
      if (isSignedIn === false) {
        storedUser.forget().catch(() => {});
        progressCache.forgetAll().catch(() => {});
      }
    }
  }, [isSignedIn, refresh]);

  // A user that didn't load, such as opening while the server wasn't answering, tries again on coming back to the front
  useEffect(() => {
    if (isSignedIn && error) return onComingToFront(AppState, refresh);
  }, [isSignedIn, error, refresh]);

  const updateUser = useCallback(
    async (update: UserUpdate) => {
      const updated = User.parse(await api("/user", { method: "PATCH", body: JSON.stringify(update) }));
      setUser(updated);
      return updated;
    },
    [api, setUser],
  );

  const saveEquipmentProfile = useCallback(
    async (input: EquipmentProfileInput, id?: string) => {
      const path = id ? `/user/equipment-profiles/${encodeURIComponent(id)}` : "/user/equipment-profiles";
      const updated = User.parse(await api(path, { method: id ? "PUT" : "POST", body: JSON.stringify(input) }));
      setUser(updated);
      return updated;
    },
    [api, setUser],
  );

  const logWeighIn = useCallback(
    async (date: string, upload: WeighInUpload, signal?: AbortSignal) => {
      const updated = User.parse(
        await api(`/weigh-ins/${date}`, { method: "PUT", body: JSON.stringify(upload), signal }),
      );
      if (!signal?.aborted) setUser(updated);
      return updated;
    },
    [api, setUser],
  );

  useSendTimeZone(user, updateUser);

  return (
    <CurrentUserContext value={{ user, error, refresh, updateUser, saveEquipmentProfile, logWeighIn }}>
      {children}
    </CurrentUserContext>
  );
}

export function useCurrentUser() {
  const context = use(CurrentUserContext);
  if (!context) throw new Error("useCurrentUser must be used inside <CurrentUserProvider>");
  return context;
}

// The Equipment Profile the user trains with by default; undefined until the user loads
export function usePrimaryEquipmentProfile() {
  return useCurrentUser().user?.equipmentProfiles.find((profile) => profile.isPrimary);
}

// The timezone the server works the user's days and weeks out in, which useSendTimeZone keeps at the phone's: the
// phone's own until the server has it
export function useTimeZone() {
  return useCurrentUser().user?.timeZone ?? getCalendars()[0].timeZone ?? "UTC";
}

// The unit every load shows in (#126): the user's choice, lb until they choose or until the user loads
export function useWeightUnit() {
  return useCurrentUser().user?.unit ?? DEFAULT_WEIGHT_UNIT;
}
