import { holdState, isHoldPaused, warmUpHold, type WarmUpMove } from "@fit/engines";
import { useEffect } from "react";
import { AccessibilityInfo, Keyboard, Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { LoadingButton } from "@/components/loading-button";
import { SafeAreaProvider, SafeAreaView } from "@/components/safe-area-view";
import { HStack, Stack } from "@/components/stack";
import { Text } from "@/components/text";
import { useNow } from "@/hooks/use-now";
import { columnMaxWidth, fonts, spacing, useTheme } from "@/theme";
import { guidedClock, warmUpHeading } from "../hold-words";
import { exerciseName, libraryExercise } from "../library";
import { useWarmUp, type CurrentWarmUp } from "../warm-up-provider";
import { BigClock } from "./big-clock";
import { SoundSwitch } from "./sound-switch";

// The warm-up, run hands-free over the Workout's first card (#240), as the guided flow runs Mobility (#200): each move's
// name, cues and countdown, what's next and how far through, with Pause, Skip and End warm-up. Nothing is logged
export function WarmUpScreen() {
  const { warmUp, endWarmUp, pauseWarmUp } = useWarmUp();
  const { colors } = useTheme();
  const move = warmUp?.moves[warmUp.index];

  // Pauses it as the Workout screen goes, so it never runs where nobody can see it
  useEffect(() => pauseWarmUp, [pauseWarmUp]);

  return (
    <Modal
      visible={!!warmUp}
      animationType="none"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (warmUp) endWarmUp(warmUp.workoutId);
      }}
    >
      {/* A presented screen needs its own provider on iOS (docs/agents/workouts.md, #68) */}
      <SafeAreaProvider>
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
          {warmUp && move ? <WarmingUp warmUp={warmUp} move={move} /> : null}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function WarmingUp({ warmUp, move }: { warmUp: CurrentWarmUp; move: WarmUpMove }) {
  const { pauseWarmUp, resumeWarmUp, skipWarmUpMove, endWarmUp } = useWarmUp();
  const now = useNow(100);
  const { run, index, moves, workoutId } = warmUp;
  const paused = isHoldPaused(run);
  // The clock may last have been looked at before the move began
  const state = holdState(warmUpHold(move), run, new Date(now));
  const heading = warmUpHeading(state, move.sides, paused);
  const { clock, label } = guidedClock(state, heading);
  const name = exerciseName(move.slug);
  const next = moves[index + 1];
  const announcement = state.phase === "lead-in" && state.side === 1 && !paused ? `${heading}: ${name}` : heading;

  useEffect(() => Keyboard.dismiss(), []);

  // Android and the web read the heading out as it changes; iOS has no live regions
  useEffect(() => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement, index]);

  return (
    <View style={styles.column}>
      <HStack align="center" style={styles.top}>
        <Text color="muted">{`Warm-up · move ${index + 1} of ${moves.length}`}</Text>
        <SoundSwitch />
      </HStack>
      <ScrollView contentContainerStyle={styles.content}>
        <BigClock heading={heading} clock={clock} label={label} announce />
        <Stack spacing={2}>
          <Text centered accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.name}>
            {name}
          </Text>
          {libraryExercise(move.slug)?.cues.map((cue) => (
            <Text key={cue} centered size="lg" color="muted">
              {cue}
            </Text>
          ))}
        </Stack>
        <Text centered color="muted">
          {next ? `Next: ${exerciseName(next.slug)}` : "Last move"}
        </Text>
      </ScrollView>
      <Stack spacing={3}>
        <HStack spacing={3}>
          <LoadingButton label="Skip" size="xl" action="secondary" onPress={skipWarmUpMove} style={styles.sideButton} />
          <LoadingButton
            label={paused ? "Resume" : "Pause"}
            size="xl"
            onPress={paused ? resumeWarmUp : pauseWarmUp}
            style={styles.mainButton}
          />
        </HStack>
        <LoadingButton
          label="End warm-up"
          size="md"
          variant="link"
          action="default"
          onPress={() => endWarmUp(workoutId)}
        />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { flex: 1, width: "100%", maxWidth: columnMaxWidth, alignSelf: "center", padding: spacing[5] },
  top: { justifyContent: "space-between", minHeight: 48 },
  content: { flexGrow: 1, justifyContent: "center", gap: spacing[6], paddingVertical: spacing[4] },
  name: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  sideButton: { flex: 1, height: 80, paddingHorizontal: spacing[1] },
  mainButton: { flex: 1.6, height: 80, paddingHorizontal: spacing[1] },
});
