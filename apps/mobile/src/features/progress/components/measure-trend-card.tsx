import type { TrendWeighIn } from "@fit/shared";
import { localDateOf } from "@fit/engines";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useTimeZone, useWeightUnit } from "@/features/user/current-user-provider";
import { spacing } from "@/theme";
import { type ChartRange, DEFAULT_RANGE } from "../chart";
import { type Measure, measureTrendView } from "../measure-trend";
import { ChartDetail } from "./chart-parts";
import { LineChart } from "./line-chart";
import { RangeSwitcher } from "./range-switcher";

const TITLES: Record<Measure, string> = { waist: "Waist", bodyFat: "Body fat" };

// The Waist or Body Fat chart under the weight trend (spec #226 stories 12 and 13): its change over the last 4 weeks as
// its headline, then a dot for each reading. Nothing under 2 readings, so a user who never enters one sees Progress as
// before
export function MeasureTrendCard({ weighIns, measure }: { weighIns: readonly TrendWeighIn[]; measure: Measure }) {
  const unit = useWeightUnit();
  const timeZone = useTimeZone();
  const [range, setRange] = useState<ChartRange>(DEFAULT_RANGE);
  const [selected, setSelected] = useState<string | null>(null);
  const view = measureTrendView(weighIns, measure, unit, range, localDateOf(new Date(), timeZone));
  if (!view) return null;
  const detail = selected ? view.details[selected] : undefined;
  const name = TITLES[measure].toLowerCase();

  return (
    <View style={styles.card}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        {TITLES[measure]}
      </Text>
      {view.change ? (
        <View style={styles.change}>
          <Text size="xl" weight="bold">
            {view.change.big}
          </Text>
          <Text size="sm" color="muted">
            {view.change.label}
          </Text>
        </View>
      ) : null}
      <RangeSwitcher range={range} onChange={setRange} />
      {view.chart.points.length ? (
        <LineChart
          chart={view.chart}
          selected={selected}
          onSelect={setSelected}
          valueLabel={(value) => value.toLocaleString()}
          pointLabel={(id) => `${view.details[id]!.date}, ${view.details[id]!.value}`}
        />
      ) : (
        <Text color="muted">{view.noneInRange}</Text>
      )}
      <ChartDetail>
        {detail ? (
          <>
            <Text size="sm" color="muted">
              {detail.date}
            </Text>
            <Text weight="bold">{detail.value}</Text>
          </>
        ) : (
          <Text size="sm" color="muted">
            Tap a dot for its date and {name}.
          </Text>
        )}
      </ChartDetail>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3] },
  change: { gap: 2 },
});
