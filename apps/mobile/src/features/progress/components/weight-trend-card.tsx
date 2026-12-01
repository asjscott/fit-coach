import { WeightTrend } from "@fit/shared";
import { localDateOf } from "@fit/engines";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { useTimeZone, useWeightUnit } from "@/features/user/current-user-provider";
import { radii, spacing, useTheme } from "@/theme";
import { type ChartRange, DEFAULT_RANGE } from "../chart";
import { weightTrendView } from "../weight-trend";
import { LineChart } from "./line-chart";
import { RangeSwitcher } from "./range-switcher";

// The weight trend (spec #214 stories 10 to 18): the two changes as its headline, then a point for each Weigh-in. The
// trend is undefined until it loads or the phone's copy is read; with neither offline, it needs a connection
export function WeightTrendCard({ trend, needsConnection }: { trend?: WeightTrend; needsConnection: boolean }) {
  const { colors } = useTheme();
  const unit = useWeightUnit();
  const timeZone = useTimeZone();
  const [range, setRange] = useState<ChartRange>(DEFAULT_RANGE);
  const [selected, setSelected] = useState<string | null>(null);
  const view = trend && weightTrendView(trend, unit, range, localDateOf(new Date(), timeZone));
  const detail = view?.kind === "chart" && selected ? view.details[selected] : undefined;

  return (
    <View style={styles.card}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        Weight trend
      </Text>
      {!view ? (
        needsConnection ? (
          <Text color="muted">The weight trend needs a connection.</Text>
        ) : (
          <Spinner />
        )
      ) : view.kind === "empty" ? (
        <Text color="muted">{view.message}</Text>
      ) : (
        <>
          <View style={styles.changes}>
            {view.changes.map((change) => (
              <View key={change.label} style={styles.change}>
                <Text size="xl" weight="bold">
                  {change.big}
                </Text>
                <Text size="sm" color="muted">
                  {change.label}
                </Text>
              </View>
            ))}
          </View>
          <RangeSwitcher range={range} onChange={setRange} />
          {view.chart.points.length ? (
            <LineChart
              chart={view.chart}
              selected={selected}
              onSelect={setSelected}
              valueLabel={(value) => value.toLocaleString()}
              pointLabel={(id) => `${view.details[id]!.date}, ${view.details[id]!.weight}`}
            />
          ) : (
            <Text color="muted">{view.noneInRange}</Text>
          )}
          <View accessibilityLiveRegion="polite" style={[styles.detail, { backgroundColor: colors.surface }]}>
            {detail ? (
              <>
                <Text size="sm" color="muted">
                  {detail.date}
                </Text>
                <Text weight="bold">{detail.weight}</Text>
              </>
            ) : (
              <Text size="sm" color="muted">
                Tap a point for its date and weight.
              </Text>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3] },
  changes: { flexDirection: "row", gap: spacing[6] },
  change: { gap: 2 },
  detail: { padding: spacing[4], borderRadius: radii.md, gap: 2 },
});
