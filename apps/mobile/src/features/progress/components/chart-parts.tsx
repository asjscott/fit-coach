import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { fontSizes, lineHeight, radii, spacing, useTheme } from "@/theme";

// Tall enough for a tapped point's detail, so a one-line hint doesn't grow when a point is tapped: by default its date
// over its value, sized to those two lines (#244)
const DETAIL_MIN_HEIGHT = spacing[4] * 2 + lineHeight(fontSizes.sm) + 2 + lineHeight(fontSizes.md);
// The strength graph's: its label over a small link button (36)
export const STRENGTH_DETAIL_MIN_HEIGHT = spacing[4] * 2 + lineHeight(fontSizes.md) + 2 + 36;

// A chart with nothing to show yet: loading, or offline with no copy kept on the phone
export function NotLoaded({ needsConnection, message }: { needsConnection: boolean; message: string }) {
  return needsConnection ? <Text color="muted">{message}</Text> : <Spinner />;
}

// The tallest height a chart's detail panel has had, so a shorter detail or hint in its place doesn't move the page
// under the finger (#214 Simulator checks). Held by a card whose panel remounts, as the strength graph's does while
// the next Exercise loads, so it keeps the height across Exercises
export function useDetailHeight(initial = DETAIL_MIN_HEIGHT) {
  const [minHeight, setMinHeight] = useState(initial);
  return {
    minHeight,
    onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      setMinHeight((height) => Math.max(height, nativeEvent.layout.height)),
  };
}

type DetailHeight = ReturnType<typeof useDetailHeight>;

// The panel under a chart telling what was tapped, read out as it changes. It keeps the tallest height it has had, or
// the one its card holds
export function ChartDetail({ children, height }: { children: ReactNode; height?: DetailHeight }) {
  const { colors } = useTheme();
  const own = useDetailHeight();
  const { minHeight, onLayout } = height ?? own;
  return (
    <View
      accessibilityLiveRegion="polite"
      onLayout={onLayout}
      style={[styles.detail, { backgroundColor: colors.surface, minHeight }]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { padding: spacing[4], borderRadius: radii.md, gap: 2 },
});
