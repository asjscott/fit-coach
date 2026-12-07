import { GoalCheck, TrainingLoad, WeightTrend } from "@fit/shared";
import { StyleSheet, View } from "react-native";
import { useServerNotAnswering } from "@/api";
import { Alert, AlertText } from "@/components/alert";
import { LoadingButton } from "@/components/loading-button";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { spacing } from "@/theme";
import { GoalCheckCard } from "../components/goal-check-card";
import { MeasureTrendCard } from "../components/measure-trend-card";
import { StrengthGraphCard } from "../components/strength-graph-card";
import { TdeeCard } from "../components/tdee-card";
import { TrainingLoadCard } from "../components/training-load-card";
import { WeightTrendCard } from "../components/weight-trend-card";
import { useProgressData } from "../hooks/use-progress-data";
import { useStrengthGraph } from "../hooks/use-strength-graph";

// Progress (spec #214 story 7): the Goal Check (spec #226 story 37), the weight trend, the waist and body-fat charts,
// then the TDEE card, then the strength graph, then Training Load (spec #246 story 47). Each chart loads on its own through useProgressData and shows its
// phone's copy offline, under one banner for the screen
export function ProgressView() {
  const goalCheck = useProgressData("goal-check", "/progress/goal-check", GoalCheck);
  const weight = useProgressData("weight", "/progress/weight", WeightTrend);
  const strength = useStrengthGraph();
  const trainingLoad = useProgressData("training-load", "/progress/training-load", TrainingLoad);
  const charts = [goalCheck, weight, ...strength.charts, trainingLoad];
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
      <GoalCheckCard check={goalCheck.data} needsConnection={goalCheck.isOffline} />
      <WeightTrendCard trend={weight.data} needsConnection={weight.isOffline} />
      {weight.data ? <MeasureTrendCard weighIns={weight.data.weighIns} measure="waist" /> : null}
      {weight.data ? <MeasureTrendCard weighIns={weight.data.weighIns} measure="bodyFat" /> : null}
      <TdeeCard />
      <StrengthGraphCard strength={strength} needsConnection={strength.charts.some((chart) => chart.isOffline)} />
      <TrainingLoadCard load={trainingLoad.data} needsConnection={trainingLoad.isOffline} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing[5], paddingBottom: spacing[8], gap: spacing[7] },
  banner: { gap: spacing[1] },
});
