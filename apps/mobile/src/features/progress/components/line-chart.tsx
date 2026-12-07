import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polygon, Polyline, Rect } from "react-native-svg";
import { Pressable } from "@/components/pressable";
import { Text } from "@/components/text";
import { radii, spacing, useTheme } from "@/theme";
import { onPhone } from "@/features/nutrition/weigh-in";
import type { LineChartModel } from "../chart";

const HEIGHT = 180;
// The value axis's numbers, right of the plot
const GUTTER = 48;
// Room inside the plot for a point on its edge
const INSET = 8;
const RADIUS = 4;
const SELECTED_RADIUS = 6;
// The strip above the plot whose markers and bands can be tapped, when there's anything to tap there
const RAIL = 28;

// Wide enough for any month's name centred on its tick
const MONTH_WIDTH = 48;

// "Sep", and the year on January's: "2027"
function monthLabel(date: string) {
  const day = onPhone(date);
  return day.getMonth() === 0 ? String(day.getFullYear()) : day.toLocaleDateString(undefined, { month: "short" });
}

// Hidden from screen readers: each point's slot says it in words instead
const decorative = {
  pointerEvents: "none",
  importantForAccessibility: "no-hide-descendants",
  accessibilityElementsHidden: true,
  "aria-hidden": true,
} as const;

// Progress's shared chart (spec #214): dated points joined by a line, or with a trend line of their own through them
// (the weekly averages, spec #226), over a time axis, with solid vertical lines (Block
// starts), dashed vertical markers (Assessments), shaded bands (deload weeks), a shaded sloped band (the Target Rate,
// spec #226) and a dashed step line (the Working Level) behind them, and series, lines with no points (Training Load,
// spec #246). lineChart in ../chart places everything; this only draws it. Each point's slot, the part of the plot
// nearer it than its neighbours, is its button. Markers and bands can be tapped too when given a handler, from a strip
// above the plot, as points take the plot's whole height
export function LineChart({
  chart,
  selected,
  onSelect,
  valueLabel,
  pointLabel,
  markerLabel,
  bandLabel,
  onSelectMarker,
  onSelectBand,
  seriesStyle,
}: {
  chart: LineChartModel;
  // The id of the point, marker or band chosen
  selected: string | null;
  onSelect: (pointId: string) => void;
  // A value axis number as read: "79.5"
  valueLabel: (value: number) => string;
  // A point in words, for screen readers: "Wed 9 Sep, 79.4 kg"
  pointLabel: (pointId: string) => string;
  markerLabel?: (markerId: string) => string;
  bandLabel?: (bandId: string) => string;
  onSelectMarker?: (markerId: string) => void;
  onSelectBand?: (bandId: string) => void;
  // How each series' line is drawn, by its id; the accent when not given
  seriesStyle?: (seriesId: string) => { color: string; dashed?: boolean };
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const plotWidth = Math.max(width - 2 * INSET, 0);
  const plotHeight = HEIGHT - 2 * INSET;
  const xOf = (x: number) => INSET + x * plotWidth;
  const yOf = (y: number) => INSET + (1 - y) * plotHeight;
  // A slot on the plot's edge reaches to the edge itself, past the inset
  const slotEdge = (x: number) => (x <= 0 ? 0 : x >= 1 ? width : xOf(x));
  const hasRail = (!!onSelectMarker && chart.markers.length > 0) || (!!onSelectBand && chart.bands.length > 0);

  return (
    <View>
      {hasRail ? (
        <View style={[styles.rail, { marginRight: GUTTER }]}>
          {onSelectBand
            ? chart.bands.map((band) => (
                <Pressable
                  key={band.id}
                  onPress={() => onSelectBand(band.id)}
                  accessibilityRole="button"
                  accessibilityLabel={bandLabel?.(band.id)}
                  accessibilityState={{ selected: selected === band.id }}
                  style={[
                    styles.railBand,
                    { left: xOf(band.x), width: Math.max(band.width * plotWidth, 12), backgroundColor: colors.raised },
                  ]}
                />
              ))
            : null}
          {onSelectMarker
            ? chart.markers.map((marker) => (
                <Pressable
                  key={marker.id}
                  onPress={() => onSelectMarker(marker.id)}
                  accessibilityRole="button"
                  accessibilityLabel={markerLabel?.(marker.id)}
                  accessibilityState={{ selected: selected === marker.id }}
                  hitSlop={8}
                  style={[styles.flag, { left: xOf(marker.x) - RAIL / 2 }]}
                >
                  <View
                    style={[
                      styles.flagDot,
                      { backgroundColor: selected === marker.id ? colors.accent : colors.subtle },
                    ]}
                  />
                </Pressable>
              ))
            : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={styles.plot} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width ? (
            <View {...decorative}>
              <Svg width={width} height={HEIGHT}>
                {chart.bands.map((band) => (
                  <Rect
                    key={band.id}
                    x={xOf(band.x)}
                    y={0}
                    width={band.width * plotWidth}
                    height={HEIGHT}
                    fill={selected === band.id ? colors.accentSoft : colors.raised}
                  />
                ))}
                {chart.slopedBand.length ? (
                  <Polygon
                    points={chart.slopedBand.map((corner) => `${xOf(corner.x)},${yOf(corner.y)}`).join(" ")}
                    fill={colors.successSoft}
                  />
                ) : null}
                {chart.valueTicks.map((tick) => (
                  <Line
                    key={tick.at}
                    x1={0}
                    x2={width}
                    y1={yOf(tick.at)}
                    y2={yOf(tick.at)}
                    stroke={colors.line}
                    strokeWidth={StyleSheet.hairlineWidth}
                  />
                ))}
                {chart.lines.map((line) => (
                  <Line
                    key={line.id}
                    x1={xOf(line.x)}
                    x2={xOf(line.x)}
                    y1={0}
                    y2={HEIGHT}
                    stroke={colors.subtle}
                    strokeWidth={1}
                  />
                ))}
                {chart.markers.map((marker) => (
                  <Line
                    key={marker.id}
                    x1={xOf(marker.x)}
                    x2={xOf(marker.x)}
                    y1={0}
                    y2={HEIGHT}
                    stroke={selected === marker.id ? colors.accent : colors.subtle}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                ))}
                {chart.steps.map((piece) => (
                  <Polyline
                    key={`${piece[0]!.x}`}
                    points={piece.map((corner) => `${xOf(corner.x)},${yOf(corner.y)}`).join(" ")}
                    fill="none"
                    stroke={colors.subtle}
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                ))}
                {chart.trend.length > 1 ? (
                  <Polyline
                    points={chart.trend.map((corner) => `${xOf(corner.x)},${yOf(corner.y)}`).join(" ")}
                    fill="none"
                    stroke={colors.accent}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                ) : null}
                {chart.series.map(({ id, line }) => {
                  const style = seriesStyle?.(id) ?? { color: colors.accent };
                  return line.length > 1 ? (
                    <Polyline
                      key={id}
                      points={line.map((corner) => `${xOf(corner.x)},${yOf(corner.y)}`).join(" ")}
                      fill="none"
                      stroke={style.color}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeDasharray={style.dashed ? "6 4" : undefined}
                    />
                  ) : null;
                })}
                {chart.joinsPoints && chart.points.length > 1 ? (
                  <Polyline
                    points={chart.points.map((point) => `${xOf(point.x)},${yOf(point.y)}`).join(" ")}
                    fill="none"
                    stroke={colors.accent}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                ) : null}
                {chart.points.map((point) => (
                  <Circle
                    key={point.id}
                    cx={xOf(point.x)}
                    cy={yOf(point.y)}
                    r={selected === point.id ? SELECTED_RADIUS : RADIUS}
                    fill={selected === point.id ? colors.accent : colors.bg}
                    stroke={colors.accent}
                    strokeWidth={2}
                  />
                ))}
              </Svg>
            </View>
          ) : null}
          {width
            ? chart.points.map((point) => (
                <Pressable
                  key={point.id}
                  onPress={() => onSelect(point.id)}
                  accessibilityRole="button"
                  accessibilityLabel={pointLabel(point.id)}
                  accessibilityState={{ selected: selected === point.id }}
                  style={[
                    styles.slot,
                    {
                      left: slotEdge(point.slot.left),
                      width: slotEdge(point.slot.left + point.slot.width) - slotEdge(point.slot.left),
                    },
                  ]}
                />
              ))
            : null}
        </View>
        <View style={styles.gutter} {...decorative}>
          {chart.valueTicks.map((tick) => (
            <Text key={tick.at} size="xs" color="subtle" style={[styles.value, { top: yOf(tick.at) - 8 }]}>
              {valueLabel(tick.value)}
            </Text>
          ))}
        </View>
      </View>
      <View style={[styles.months, { marginRight: GUTTER }]} {...decorative}>
        {chart.timeTicks.map((tick) => (
          <Text
            key={tick.date}
            size="xs"
            color="subtle"
            style={[styles.month, { left: xOf(tick.at) - MONTH_WIDTH / 2 }]}
          >
            {monthLabel(tick.date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { height: RAIL },
  railBand: { position: "absolute", top: RAIL / 2 - 3, height: 6, borderRadius: radii.pill },
  flag: { position: "absolute", width: RAIL, height: RAIL, alignItems: "center", justifyContent: "center" },
  flagDot: { width: 10, height: 10, borderRadius: radii.pill },
  row: { flexDirection: "row" },
  plot: { flex: 1, height: HEIGHT },
  slot: { position: "absolute", top: 0, bottom: 0 },
  gutter: { width: GUTTER, height: HEIGHT },
  value: { position: "absolute", left: spacing[2], lineHeight: 16 },
  months: { height: 20, marginTop: spacing[1] },
  // Centred on its tick, without measuring each label
  month: { position: "absolute", width: MONTH_WIDTH, textAlign: "center" },
});
