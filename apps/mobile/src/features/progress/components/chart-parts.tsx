import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { radii, spacing, useTheme } from "@/theme";

// A chart with nothing to show yet: loading, or offline with no copy kept on the phone
export function NotLoaded({ needsConnection, message }: { needsConnection: boolean; message: string }) {
  return needsConnection ? <Text color="muted">{message}</Text> : <Spinner />;
}

// The panel under a chart telling what was tapped, read out as it changes
export function ChartDetail({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.detail, { backgroundColor: colors.surface }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { padding: spacing[4], borderRadius: radii.md, gap: 2 },
});
