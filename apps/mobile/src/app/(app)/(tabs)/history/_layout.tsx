import { Stack } from "expo-router";
import { useStackScreenOptions } from "@/hooks/use-stack-screen-options";

// An old /history/[id] link opened before the tab has mounted still has Progress under it to go back to
export const unstable_settings = { initialRouteName: "index" };

export default function HistoryLayout() {
  return (
    <Stack screenOptions={useStackScreenOptions()}>
      <Stack.Screen name="index" options={{ title: "Progress" }} />
      <Stack.Screen name="[id]" options={{ title: "Workout" }} />
    </Stack>
  );
}
