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
import { Text } from "@/components/text";
import { useTimeZone, useWeightUnit } from "@/features/user/current-user-provider";
import { exerciseName } from "@/features/workouts/library";
import { spacing } from "@/theme";
import { type ChartRange, DEFAULT_RANGE } from "../chart";
import type { StrengthGraphData } from "../hooks/use-strength-graph";
import { strengthGraphView } from "../strength-graph";
import { ChartDetail, STRENGTH_DETAIL_MIN_HEIGHT, NotLoaded, useDetailHeight } from "./chart-parts";
import { LineChart } from "./line-chart";
import { RangeSwitcher } from "./range-switcher";

// The strength graph (spec #214 stories 42 to 62): pick an Exercise, then its best Set from each Workout as points and
// the Working Level as a dashed line. A tapped point tells its Set and date, with a link to its Workout in History.
// Block starts are lines and deload weeks shaded, tapped for "Deload"; an Assessment's marker opens its results.
// Offline with nothing loaded yet, it needs a connection
export function StrengthGraphCard({
  strength: { exercises, slug, graph, choose },
  needsConnection,
}: {
  strength: StrengthGraphData;
  needsConnection: boolean;
}) {
  const unit = useWeightUnit();
  const timeZone = useTimeZone();
  const [range, setRange] = useState<ChartRange>(DEFAULT_RANGE);
  const [selected, setSelected] = useState<string | null>(null);
  // The last graph's height, kept while the next Exercise's loads, so the page doesn't shrink and jump (#214)
  const [graphHeight, setGraphHeight] = useState(0);
  // The detail panel's tallest height, kept across Exercises: a hint without Assessment dots is a line shorter (#214)
  const detailHeight = useDetailHeight(STRENGTH_DETAIL_MIN_HEIGHT);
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
  const deload = view && selected ? view.deloads[selected] : undefined;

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
        <NotLoaded needsConnection={needsConnection} message="The strength graph needs a connection." />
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
          <View
            style={[styles.graph, !view && { minHeight: graphHeight }]}
            onLayout={({ nativeEvent }) => {
              if (view) setGraphHeight(nativeEvent.layout.height);
            }}
          >
            {!view ? (
              <NotLoaded needsConnection={needsConnection} message="This Exercise's graph needs a connection." />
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
                    bandLabel={(id) => `${view.deloads[id]!.label}, ${view.deloads[id]!.dates}`}
                    onSelectBand={setSelected}
                    markerLabel={(id) => view.assessments[id]!.label}
                    onSelectMarker={(id) => router.push({ pathname: "/assessment-results", params: { id } })}
                  />
                ) : (
                  <Text color="muted">No Workouts with this Exercise in this range.</Text>
                )}
                <ChartDetail height={detailHeight}>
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
                        onPress={() => router.push({ pathname: "/workouts/[id]", params: { id: detail.workoutId } })}
                      />
                    </>
                  ) : deload ? (
                    <>
                      <Text weight="bold">{deload.label}</Text>
                      <Text size="sm" color="muted">
                        {deload.dates}
                      </Text>
                    </>
                  ) : (
                    <Text size="sm" color="muted">
                      {[
                        "Tap a point for its Set and date.",
                        view.chart.steps.length ? "The dashed line is your Working Level." : null,
                        view.chart.lines.length ? "A solid line starts each Block." : null,
                        view.chart.bands.length ? "Shaded weeks are deload weeks." : null,
                        view.chart.markers.length ? "Tap a dot above the graph for that Assessment's results." : null,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    </Text>
                  )}
                </ChartDetail>
              </>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3] },
  graph: { gap: spacing[3] },
  headline: { gap: 2 },
  link: { alignSelf: "flex-start" },
});
