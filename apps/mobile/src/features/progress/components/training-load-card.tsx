import type { TrainingLoad } from "@fit/shared";
import { localDateOf } from "@fit/engines";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useTimeZone } from "@/features/user/current-user-provider";
import { radii, spacing, useTheme } from "@/theme";
import { type ChartRange, DEFAULT_RANGE } from "../chart";
import { type TrainingLoadLine, trainingLoadView } from "../training-load";
import { NotLoaded } from "./chart-parts";
import { LineChart } from "./line-chart";
import { RangeSwitcher } from "./range-switcher";

// Training Load (spec #246 stories 47 and 48, #252): today's Fitness, Recent Load and Form as its headline, then their
// three lines, with what Form means. Advice only (ADR 0012). Undefined until it loads or the phone's copy is read
export function TrainingLoadCard({ load, needsConnection }: { load?: TrainingLoad; needsConnection: boolean }) {
  const { colors } = useTheme();
  const timeZone = useTimeZone();
  const [range, setRange] = useState<ChartRange>(DEFAULT_RANGE);
  const view = load && trainingLoadView(load, range, localDateOf(new Date(), timeZone));
  const lineStyle: Record<TrainingLoadLine, { color: string; dashed?: boolean }> = {
    fitness: { color: colors.accent },
    recentLoad: { color: colors.warning },
    form: { color: colors.subtle, dashed: true },
  };

  return (
    <View style={styles.card}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        Training Load
      </Text>
      {!view ? (
        <NotLoaded needsConnection={needsConnection} message="Training Load needs a connection." />
      ) : view.kind === "waiting" ? (
        <Text color="muted">{view.message}</Text>
      ) : (
        <>
          <View style={styles.today}>
            {view.today.map(({ id, label, value }) => (
              <View key={id} style={styles.stat} accessible accessibilityLabel={`${label} today, ${value}`}>
                <Text size="xl" weight="bold">
                  {value}
                </Text>
                <View style={styles.legend}>
                  <View
                    style={[
                      styles.swatch,
                      { borderColor: lineStyle[id].color },
                      lineStyle[id].dashed ? styles.dashed : { backgroundColor: lineStyle[id].color },
                    ]}
                  />
                  <Text size="sm" color="muted">
                    {label}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <RangeSwitcher range={range} onChange={setRange} />
          <LineChart
            chart={view.chart}
            selected={null}
            onSelect={() => {}}
            valueLabel={(value) => value.toLocaleString()}
            pointLabel={() => ""}
            seriesStyle={(id) => lineStyle[id as TrainingLoadLine]}
          />
          <Text size="sm" color="muted">
            Fitness is what you're used to, over 6 weeks; Recent Load is the last week. Form below zero means you're
            doing more than you're used to. Advice only: it never changes your plan.
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3] },
  today: { flexDirection: "row", gap: spacing[6] },
  stat: { gap: 2 },
  legend: { flexDirection: "row", alignItems: "center", gap: spacing[1] },
  swatch: { width: 12, height: 3, borderRadius: radii.pill, borderWidth: 1 },
  dashed: { borderStyle: "dashed" },
});
