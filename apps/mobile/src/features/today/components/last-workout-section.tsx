import type { Workout } from "@fit/shared";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/components/icons";
import { SectionLabel } from "@/components/section-label";
import { Text } from "@/components/text";
import { spacing, useTheme } from "@/theme";
import { lastWorkoutHeadline } from "../today-status";

const ROW_HEIGHT = 44;

// The most recent Workout in one row, "Last workout · Chest, back and quads · Yesterday", opening its detail as History
// does. Offline only a Pending Workout can be shown; without one, the section says it needs a connection
export function LastWorkoutSection({
  workout,
  isOffline,
  now,
}: {
  workout: (Workout & { isPending: boolean }) | undefined;
  isOffline: boolean;
  now: Date;
}) {
  const { colors } = useTheme();

  if (!workout) {
    return (
      <View style={{ gap: spacing[3] }}>
        <SectionLabel>Last workout</SectionLabel>
        <Text color="muted">
          {isOffline
            ? "Your last Workout needs a connection."
            : "Nothing yet. Your last Workout shows here once you finish one."}
        </Text>
      </View>
    );
  }

  return (
    <View>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push({ pathname: "/workouts/[id]", params: { id: workout.id } })}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.raised }]}
      >
        <Text weight="semiBold" style={{ flex: 1 }}>
          {lastWorkoutHeadline(workout, now)}
        </Text>
        <Icon name="chevronRight" size={18} color="muted" />
      </Pressable>
      {workout.isPending ? (
        <Text size="xs" weight="semiBold" color="muted">
          Waiting to sync
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: ROW_HEIGHT },
});
