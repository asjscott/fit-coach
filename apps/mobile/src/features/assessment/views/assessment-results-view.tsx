import {
  ASSESSMENT_PATTERNS,
  estimatedFrom,
  pendingAssessment,
  referencePatternOf,
  withPending,
  workingLevelSections,
} from "@fit/engines";
import type { AssessmentTest, Pattern, TestedPattern, WeightUnit, WorkingLevel } from "@fit/shared";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { LoadingButton } from "@/components/loading-button";
import { Loading } from "@/components/loading";
import { Screen } from "@/components/screen";
import { SectionLabel } from "@/components/section-label";
import { Text } from "@/components/text";
import { spacing, useTheme } from "@/theme";
import { patternLabels } from "@/features/exercises/labels";
import { useCurrentUser, usePrimaryEquipmentProfile, useWeightUnit } from "@/features/user/current-user-provider";
import { describeSet, weightLabel } from "@/features/workouts/format";
import { exerciseName } from "@/features/workouts/library";
import { useLogbook } from "@/features/workouts/logbook-provider";
import { SyncingNote } from "../components/syncing-note";
import { useAssessmentResults } from "../hooks/use-assessment-results";
import type { ResultsOf } from "../results-path";
import { workingLevelLabel } from "../working-level-label";

const ESTIMATED_CAPTIONS = {
  "other-results": "Estimated from your other results",
  "typical-values": "Estimated from typical values",
};

// What a bodyweight or timed test's one Set measured; a carry is never a test, but is a Set too
const ONE_SET_CAPTIONS = { bodyweight: "Rep maximum", timed: "Held", carried: "Carried" } as const;

// "16.8 kg" Estimated maximum. A bodyweight or timed test shows its one Set: a bodyweight maximum's kg, of body
// weight × a share, means little to the user. In the user's unit
function maximumLabel({ topSet, maximum, loadLimited }: AssessmentTest, unit: WeightUnit) {
  if (topSet.kind !== "external") return { value: describeSet(topSet, unit), caption: ONE_SET_CAPTIONS[topSet.kind] };
  const weight = weightLabel(maximum, unit);
  return loadLimited
    ? { value: `at least ${weight}`, caption: "Limited by your equipment" }
    : { value: weight, caption: "Estimated maximum" };
}

// The newest Assessment's results, or one's named by its id or one of its Workouts (#218). For the newest, "Results once
// synced" while an Assessment Workout is Pending, since the server works out the Assessment. An older one shows its
// tests alone, as a newer Assessment replaced its Working Levels
export default function AssessmentResultsView() {
  const named = useLocalSearchParams<ResultsOf>();
  const isNamed = !!(named.id || named.workoutId);
  const { results, error, refresh } = useAssessmentResults(named);
  const { pending } = useLogbook();
  const primary = usePrimaryEquipmentProfile();
  const injuries = useCurrentUser().user?.profile.injuries;

  if (!isNamed && pendingAssessment(withPending(pending, null))) {
    return (
      <Screen edges={["bottom"]}>
        <SyncingNote />
      </Screen>
    );
  }

  if (results === undefined && !error) return <Loading message="Loading results..." />;
  if (results === undefined) {
    return (
      <Screen edges={["bottom"]}>
        <Text color="danger">{error}</Text>
        <LoadingButton label="Try again" action="secondary" onPress={refresh} style={styles.retry} />
      </Screen>
    );
  }
  if (results === null) {
    return (
      <Screen edges={["bottom"]}>
        <Text color="muted">
          {isNamed
            ? "These results aren't on the server."
            : "Results show once your Assessment Workout has reached the server."}
        </Text>
      </Screen>
    );
  }

  const { patterns } = results.assessment;
  const estimatedCaption = (pattern: Pattern) =>
    ESTIMATED_CAPTIONS[estimatedFrom(referencePatternOf(pattern), patterns)];
  const sections = primary ? workingLevelSections(results.workingLevels, primary, patterns, injuries ?? []) : [];
  return (
    <Screen scroll="screen" edges={["bottom"]}>
      <SectionLabel style={styles.sectionLabel}>Tests</SectionLabel>
      {ASSESSMENT_PATTERNS.map((pattern) => {
        const result = patterns[pattern];
        if (!result) return null;
        return result.estimated ? (
          <EstimatedRow key={pattern} pattern={pattern} caption={estimatedCaption(pattern)} />
        ) : (
          <TestRow key={pattern} test={result} />
        );
      })}
      {sections.length > 0 ? (
        <>
          <Text weight="semiBold" style={styles.heading}>
            Starting Working Levels
          </Text>
          {sections.map((section) => (
            <View key={section.pattern} style={styles.section}>
              <SectionLabel style={section.estimated ? undefined : styles.sectionLabel}>
                {patternLabels[section.pattern]}
              </SectionLabel>
              {section.estimated ? (
                <Text size="sm" color="muted" style={styles.sectionLabel}>
                  {estimatedCaption(section.pattern)}
                </Text>
              ) : null}
              {section.workingLevels.map((level) => (
                <WorkingLevelRow key={level.slug} level={level} />
              ))}
            </View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

// "Goblet squat" and "12 kg × 8"
function WorkingLevelRow({ level }: { level: WorkingLevel }) {
  const { colors } = useTheme();
  const unit = useWeightUnit();
  return (
    <View style={[styles.levelRow, { borderTopColor: colors.line }]}>
      <Text style={{ flex: 1 }}>{exerciseName(level.slug)}</Text>
      <Text weight="semiBold">{workingLevelLabel(level, unit)}</Text>
    </View>
  );
}

// "Push", "Not tested" and what it's estimated from
function EstimatedRow({ pattern, caption }: { pattern: TestedPattern; caption: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text weight="semiBold">{patternLabels[pattern]}</Text>
        <Text size="sm" color="muted">
          Not tested
        </Text>
      </View>
      <View style={styles.maximum}>
        <Text size="xs" color="muted">
          {caption}
        </Text>
      </View>
    </View>
  );
}

// "Goblet squat", its top Set "14 kg × 5 at RPE 9", and "16.8 kg" Estimated maximum
function TestRow({ test }: { test: AssessmentTest }) {
  const { colors } = useTheme();
  const unit = useWeightUnit();
  const rpe = test.topSet.rpe === undefined ? "" : ` at RPE ${test.topSet.rpe}`;
  const maximum = maximumLabel(test, unit);
  return (
    <View style={[styles.row, { borderTopColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text weight="semiBold">{exerciseName(test.slug)}</Text>
        <Text size="sm" color="muted">
          {`Top Set ${describeSet(test.topSet, unit)}${rpe}`}
        </Text>
      </View>
      <View style={styles.maximum}>
        <Text weight="semiBold">{maximum.value}</Text>
        <Text size="xs" color="muted">
          {maximum.caption}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { marginBottom: spacing[2] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    minHeight: 64,
    paddingVertical: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  maximum: { alignItems: "flex-end" },
  heading: { marginTop: spacing[6] },
  section: { marginTop: spacing[4] },
  levelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    minHeight: 48,
    paddingVertical: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  retry: { marginTop: spacing[4] },
});
