import { localDateOf } from "@fit/engines";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { LoadingButton } from "@/components/loading-button";
import {
  Select,
  SelectBackdrop,
  SelectContent,
  SelectDragIndicator,
  SelectDragIndicatorWrapper,
  SelectIcon,
  SelectInput,
  SelectItem,
  SelectPortal,
  SelectScrollView,
  SelectTrigger,
} from "@/components/select";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { useTimeZone, useWeightUnit } from "@/features/user/current-user-provider";
import { exerciseName } from "@/features/workouts/library";
import { radii, spacing, useTheme } from "@/theme";
import { type ChartRange, DEFAULT_RANGE } from "../chart";
import type { StrengthGraphData } from "../hooks/use-strength-graph";
import { strengthGraphView } from "../strength-graph";
import { LineChart } from "./line-chart";
import { RangeSwitcher } from "./range-switcher";

// The strength graph (spec #214 stories 42 to 58): pick an Exercise, then its best Set from each Workout as points and
// the Working Level as a dashed line. A tapped point tells its Set and date, with a link to its Workout in History.
// Offline with nothing loaded yet, it needs a connection
export function StrengthGraphCard({
  strength: { exercises, slug, graph, choose },
  needsConnection,
}: {
  strength: StrengthGraphData;
  needsConnection: boolean;
}) {
  const { colors } = useTheme();
  const unit = useWeightUnit();
  const timeZone = useTimeZone();
  const [range, setRange] = useState<ChartRange>(DEFAULT_RANGE);
  const [selected, setSelected] = useState<string | null>(null);
  const shownGraph = graph?.slug === slug ? graph : undefined;
  const view =
    shownGraph &&
    strengthGraphView(shownGraph, {
      exercise: exercises?.find((exercise) => exercise.slug === slug),
      unit,
      range,
      today: localDateOf(new Date(), timeZone),
      timeZone,
    });
  const detail = view && selected ? view.details[selected] : undefined;

  const pick = (picked: string) => {
    setSelected(null);
    choose(picked);
  };

  return (
    <View style={styles.card}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        Strength
      </Text>
      {!exercises ? (
        needsConnection ? (
          <Text color="muted">The strength graph needs a connection.</Text>
        ) : (
          <Spinner />
        )
      ) : !slug ? (
        <Text color="muted">Your strength graph shows once you've logged a Set.</Text>
      ) : (
        <>
          <Select selectedValue={slug} onValueChange={pick}>
            <SelectTrigger>
              <SelectInput value={exerciseName(slug)} />
              <SelectIcon />
            </SelectTrigger>
            <SelectPortal>
              <SelectBackdrop />
              <SelectContent>
                <SelectDragIndicatorWrapper>
                  <SelectDragIndicator />
                </SelectDragIndicatorWrapper>
                <SelectScrollView>
                  {exercises.map((exercise) => (
                    <SelectItem key={exercise.slug} value={exercise.slug} label={exerciseName(exercise.slug)} />
                  ))}
                </SelectScrollView>
              </SelectContent>
            </SelectPortal>
          </Select>
          {!view ? (
            needsConnection ? (
              <Text color="muted">This Exercise's graph needs a connection.</Text>
            ) : (
              <Spinner />
            )
          ) : (
            <>
              <View style={styles.headline}>
                <Text size="sm" color="muted">
                  {view.measureLabel}
                </Text>
                {view.movedUpFrom ? (
                  <Text size="sm" color="muted">
                    {view.movedUpFrom}
                  </Text>
                ) : null}
              </View>
              <RangeSwitcher range={range} onChange={setRange} />
              {view.noPoints ? (
                <Text color="muted">{view.noPoints}</Text>
              ) : view.chart.points.length ? (
                <LineChart
                  chart={view.chart}
                  selected={selected}
                  onSelect={setSelected}
                  valueLabel={view.valueLabel}
                  pointLabel={(id) => view.details[id]!.label}
                />
              ) : (
                <Text color="muted">No Workouts with this Exercise in this range.</Text>
              )}
              <View accessibilityLiveRegion="polite" style={[styles.detail, { backgroundColor: colors.surface }]}>
                {detail ? (
                  <>
                    <Text weight="bold">{detail.label}</Text>
                    <LoadingButton
                      label="Open Workout"
                      icon="chevronRight"
                      size="sm"
                      action="secondary"
                      variant="link"
                      style={styles.link}
                      onPress={() => router.push({ pathname: "/history/[id]", params: { id: detail.workoutId } })}
                    />
                  </>
                ) : (
                  <Text size="sm" color="muted">
                    {view.chart.steps.length
                      ? "Tap a point for its Set and date. The dashed line is your Working Level."
                      : "Tap a point for its Set and date."}
                  </Text>
                )}
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3] },
  headline: { gap: 2 },
  detail: { padding: spacing[4], borderRadius: radii.md, gap: 2 },
  link: { alignSelf: "flex-start" },
});
