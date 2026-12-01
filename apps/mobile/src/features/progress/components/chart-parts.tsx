import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { fontSizes, lineHeight, radii, spacing, useTheme } from "@/theme";

// Tall enough for a tapped point's detail: its label over a small link button (36), so a one-line hint doesn't grow
// when a point is tapped
const DETAIL_MIN_HEIGHT = spacing[4] * 2 + lineHeight(fontSizes.md) + 2 + 36;

// A chart with nothing to show yet: loading, or offline with no copy kept on the phone
export function NotLoaded({ needsConnection, message }: { needsConnection: boolean; message: string }) {
  return needsConnection ? <Text color="muted">{message}</Text> : <Spinner />;
}

// The panel under a chart telling what was tapped, read out as it changes. It keeps the tallest height it has had, so
// a shorter detail in place of the hint doesn't move the page under the finger (#214 Simulator checks); remount it
// (a key) when what it can show changes
export function ChartDetail({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const [minHeight, setMinHeight] = useState(DETAIL_MIN_HEIGHT);
  return (
    <View
      accessibilityLiveRegion="polite"
      onLayout={({ nativeEvent }) => setMinHeight((height) => Math.max(height, nativeEvent.layout.height))}
      style={[styles.detail, { backgroundColor: colors.surface, minHeight }]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { padding: spacing[4], borderRadius: radii.md, gap: 2 },
});
