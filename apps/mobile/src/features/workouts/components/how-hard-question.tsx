import { EFFORT_HOW_HARD } from "@fit/engines";
import { EFFORTS, HOW_HARD_MAX } from "@fit/shared";
import { StyleSheet, View } from "react-native";
import { Pressable } from "@/components/pressable";
import { Stack } from "@/components/stack";
import { Text } from "@/components/text";
import { radii, spacing, useTheme } from "@/theme";
import { EFFORT_LABELS } from "../../activities/activity-form";

const CHOICES = Array.from({ length: HOW_HARD_MAX + 1 }, (_, i) => i);

// CR-10's anchors, as #252 labels them: each Effort's word at the how hard it stands for (3, 5 and 7), and 10 Max
const HOW_HARD_LABELS: Partial<Record<number, string>> = {
  ...Object.fromEntries(EFFORTS.map((effort) => [EFFORT_HOW_HARD[effort], EFFORT_LABELS[effort].label])),
  [HOW_HARD_MAX]: "Max",
};
const LEGEND = Object.entries(HOW_HARD_LABELS)
  .map(([value, label]) => `${value} ${label}`)
  .join(" · ");

// Finish's optional "How hard was that?" for the Workout's Training Load (#252, ADR 0012): one tap on 0 to 10 answers,
// a tap on the chosen one takes it back, and saving without one counts it as 5
export function HowHardQuestion({ value, onChange }: { value?: number; onChange: (value?: number) => void }) {
  const { colors } = useTheme();
  const chosen = value === undefined ? "Optional" : [value, HOW_HARD_LABELS[value]].filter(Boolean).join(" · ");
  return (
    <Stack spacing={2}>
      <View style={styles.heading}>
        <Text weight="semiBold">How hard was that?</Text>
        <Text size="sm" color="muted">
          {chosen}
        </Text>
      </View>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="How hard was that?">
        {CHOICES.map((choice) => {
          const selected = choice === value;
          return (
            <Pressable
              key={choice}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={[choice, HOW_HARD_LABELS[choice]].filter(Boolean).join(", ")}
              onPress={() => onChange(selected ? undefined : choice)}
              style={[
                styles.choice,
                { borderColor: colors.inputBorder, backgroundColor: colors.surface },
                selected && { borderColor: colors.accent, backgroundColor: colors.accentSoft },
              ]}
            >
              <Text size="sm" weight="semiBold" color={selected ? "accent" : "muted"}>
                {String(choice)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text size="xs" color="muted">
        {LEGEND}
      </Text>
    </Stack>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing[3] },
  choices: { flexDirection: "row", gap: 4 },
  choice: { flex: 1, alignItems: "center", paddingVertical: spacing[2], borderRadius: radii.sm, borderWidth: 1 },
});
