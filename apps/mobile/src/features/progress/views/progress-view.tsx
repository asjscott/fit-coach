import { WeightTrend } from "@fit/shared";
import { StyleSheet, View } from "react-native";
import { useServerNotAnswering } from "@/api";
import { Alert, AlertText } from "@/components/alert";
import { LoadingButton } from "@/components/loading-button";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { spacing } from "@/theme";
import { TdeeCard } from "../components/tdee-card";
import { WeightTrendCard } from "../components/weight-trend-card";
import { useProgressData } from "../hooks/use-progress-data";

// Progress (spec #214 story 7): the weight trend, then the TDEE card, then the strength graph. Each chart loads on its
// own through useProgressData and shows its phone's copy offline, under one banner for the screen
export function ProgressView() {
  const weight = useProgressData("weight", "/progress/weight", WeightTrend);
  // The TDEE card (#221) and strength graph (#219) add theirs here
  const charts = [weight];
  const serverNotAnswering = useServerNotAnswering();
  const offline = charts.some((chart) => chart.isOffline);
  const failed = charts.find((chart) => chart.error && !chart.isOffline);
  const retry = () => Promise.all(charts.map((chart) => chart.refresh()));

  return (
    <Screen scroll="screen" edges={["bottom"]} padded={false} contentStyle={styles.page}>
      {offline ? (
        <View style={styles.banner}>
          <Alert action="muted">
            <AlertText>
              {serverNotAnswering
                ? "Can't reach Fit Coach. Showing your charts as they last loaded."
                : "No connection. Showing your charts as they last loaded."}
            </AlertText>
          </Alert>
          <LoadingButton label="Try again" size="sm" action="secondary" variant="link" onPress={retry} />
        </View>
      ) : failed ? (
        <Text color="danger">{failed.error}</Text>
      ) : null}
      <WeightTrendCard trend={weight.data} needsConnection={weight.isOffline} />
      <TdeeCard />
      {/* Slot: the strength graph (#219) */}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing[5], paddingBottom: spacing[8], gap: spacing[7] },
  banner: { gap: spacing[1] },
});
