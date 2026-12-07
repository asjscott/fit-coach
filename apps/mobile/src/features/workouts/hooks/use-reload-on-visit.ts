import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useReloadOnPull } from "@/contexts/pull-to-refresh";
import { onComingToFront } from "../coming-to-front";
import { useLogbook } from "../logbook-provider";

// Keeps a screen's server data current: reloads on every visit, coming back to the front included (a screen left
// offline then shows the server once it answers again, NA1), and when a Pending Workout uploads and leaves the phone,
// since that can change what the server has, and on a pull-to-refresh where the screen has one (RA1). `reload` must
// be stable
export function useReloadOnVisit(reload: () => unknown) {
  const { pending, pendingActivities } = useLogbook();
  useReloadOnPull(reload);

  useFocusEffect(
    useCallback(() => {
      reload();
      return onComingToFront(AppState, reload);
    }, [reload]),
  );

  // A Pending Activity uploading changes it too (#247)
  const waiting = pending.length + pendingActivities.length;
  const pendingCount = useRef(waiting);
  useEffect(() => {
    if (waiting < pendingCount.current) reload();
    pendingCount.current = waiting;
  }, [waiting, reload]);
}
