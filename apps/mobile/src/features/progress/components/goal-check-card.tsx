import type { GoalCheck } from "@fit/shared";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useWeightUnit } from "@/features/user/current-user-provider";
import { spacing } from "@/theme";
import { goalCheckView } from "../goal-check";
import { NotLoaded } from "./chart-parts";

// The Goal Check at the top of Progress (spec #226 story 37): the verdict, then the rate against the Target Rate, or
// the week that needs a Weigh-in, the Waist, Body Fat and strength signals, and how far away the Goal Weight is.
// Undefined until it loads or the phone's copy is read; with neither offline, it needs a connection
export function GoalCheckCard({ check, needsConnection }: { check?: GoalCheck; needsConnection: boolean }) {
  const unit = useWeightUnit();
  const view = check && goalCheckView(check, unit);
  return (
    <View style={styles.card}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        Goal Check
      </Text>
      {!view ? (
        <NotLoaded needsConnection={needsConnection} message="The Goal Check needs a connection." />
      ) : (
        <>
          {view.verdict ? (
            <Text size="xl" weight="bold" color={view.onTrack ? "success" : "text"}>
              {view.verdict}
            </Text>
          ) : null}
          <Text size="sm" color="muted">
            {view.detail}
          </Text>
          {view.signals.map((signal) => (
            <Text key={signal} size="sm">
              {signal}
            </Text>
          ))}
          {view.goalWeight ? <Text size="sm">{view.goalWeight}</Text> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[2] },
});
