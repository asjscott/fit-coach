import { useAuth } from "@clerk/expo";
import { canAssess, usualWorkoutLength } from "@fit/engines";
import { hasGoalWeight, HealthResponse, WeightUnit } from "@fit/shared";
import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { Chip } from "@/components/chip";
import { Divider } from "@/components/divider";
import { Icon, type IconName } from "@/components/icons";
import { LoadingButton } from "@/components/loading-button";
import { Pressable } from "@/components/pressable";
import { Screen } from "@/components/screen";
import { SectionLabel } from "@/components/section-label";
import { HStack, Stack } from "@/components/stack";
import { Switch } from "@/components/switch";
import { Text } from "@/components/text";
import { useToast } from "@/contexts/toast-context";
import { equipmentSummary } from "@/features/equipment/equipment-summary";
import { useChosenTests } from "@/features/assessment/hooks/use-chosen-tests";
import { useStartAssessment } from "@/features/assessment/hooks/use-start-assessment";
import {
  ActivityLevelRow,
  DietRow,
  FibreTargetRow,
  WeighInDayRow,
  WeighInRow,
} from "@/features/nutrition/components/nutrition-rows";
import { profileTargets, type ProfileTargets } from "@/features/progress/targets-start";
import { useCurrentUser, usePrimaryEquipmentProfile, useWeightUnit } from "@/features/user/current-user-provider";
import { GoalWeightRow } from "@/features/user/components/goal-weight-row";
import { genderLabel } from "@/features/user/components/form/fields/user-gender-field";
import { goalLabel } from "@/features/user/components/form/fields/user-goal-field";
import { injuryLabel } from "@/features/user/components/form/fields/user-injuries-field";
import { calorieStepLine } from "@/features/user/calorie-step";
import { targetRateLine } from "@/features/user/target-rate";
import { workoutLengthLabel } from "@/features/user/components/form/fields/user-workout-length-field";
import { SignOutModal, signOutWarning } from "@/features/workouts/components/sign-out-modal";
import { useLogbook } from "@/features/workouts/logbook-provider";
import { useApi } from "@/api";
import { radii, spacing, useTheme } from "@/theme";

export default function ProfileView() {
  const { signOut } = useAuth();
  const { user } = useCurrentUser();
  const equipment = usePrimaryEquipmentProfile();
  const unit = useWeightUnit();
  const logbook = useLogbook();
  const assessment = useStartAssessment();
  const tests = useChosenTests();
  const { showToast } = useToast();
  // What signing out would lose, while the user confirms; null when not asking
  const [signOutWarningText, setSignOutWarningText] = useState<string | null>(null);

  // Clears the phone first, so the next person on a shared phone can't see this user's
  // Workouts; if that fails the user stays signed in
  const signOutAndClear = async () => {
    try {
      await logbook.clear();
    } catch (err) {
      showToast("Couldn't sign out", { error: err });
      return;
    }
    setSignOutWarningText(null);
    await signOut();
  };

  // Counts the Pending Workouts on the phone now, so the warning is never out of date
  const handleSignOut = async () => {
    let warning: string | null;
    try {
      warning = signOutWarning(await logbook.pendingCount(), logbook.workout !== null);
    } catch (err) {
      showToast("Couldn't sign out", { error: err });
      return;
    }
    if (warning) setSignOutWarningText(warning);
    else await signOutAndClear();
  };

  // The layout only renders this screen once the user is loaded and onboarded
  if (!user?.onboardedAt) return null;
  const { profile } = user;

  return (
    <Screen scroll="screen" edges={["bottom"]}>
      <Stack spacing={5}>
        <LinkRow icon="dumbbell" label="Exercise library" href="/profile/exercises" />
        <Section label="Training">
          <Stack spacing={1}>
            <Row label="Goal" value={profile.goal && goalLabel(profile.goal)} />
            {/* The Goal's Target Rate, which the Goal Check judges the weight rate against (spec #226 story 18) */}
            {profile.goal && profile.weightKg ? (
              <Text size="sm" color="muted">
                {targetRateLine(profile.goal, profile.weightKg, unit)}
              </Text>
            ) : null}
          </Stack>
          {/* Where lose_fat and build_muscle are heading; recomp and athletic hold weight steady (spec #226 story 57) */}
          {profile.goal && hasGoalWeight(profile.goal) ? <GoalWeightRow /> : null}
          <Row label="Days per week" value={profile.daysPerWeek} />
          <Row label="Workout Length" value={workoutLengthLabel(usualWorkoutLength(profile))} />
          <Row label="Equipment" value={equipmentSummary(equipment, unit)} />
          <Row
            label="Injuries"
            value={profile.injuries?.length ? profile.injuries.map(injuryLabel).join(", ") : "None"}
          />
          <UnitRow />
          {profile.goal === "athletic" ? <IncludeJumps on={profile.includeJumps ?? false} /> : null}
        </Section>
        <Divider />
        <Section label="Nutrition">
          {user.targetsStart ? <TargetsRow targets={profileTargets(user.targetsStart)} /> : null}
          <CalorieStepRow />
          <ActivityLevelRow />
          <FibreTargetRow />
          <DietRow />
          <WeighInRow />
          <WeighInDayRow />
        </Section>
        <Divider />
        {/* Retaking lives here for now: Today only offers the first Assessment, then its Results */}
        <Section label="Assessment">
          <Text size="sm" color="muted">
            Retake after a break or a big change. A new Assessment replaces your Working Levels.
          </Text>
          {!canAssess(tests) ? (
            <Text size="sm" color="muted">
              No Assessment test suits your injuries and equipment.
            </Text>
          ) : logbook.workout ? (
            <Text size="sm" color="muted">
              Finish your Workout in progress first.
            </Text>
          ) : (
            <LoadingButton
              label="Retake assessment"
              action="secondary"
              icon="dumbbell"
              loading={assessment.starting}
              onPress={assessment.start}
            />
          )}
        </Section>
        <Divider />
        <Section label="Profile">
          <Row label="Gender" value={profile.gender && genderLabel(profile.gender)} />
          <Row label="Age" value={profile.birthYear && `${new Date().getFullYear() - profile.birthYear}`} />
          <Row label="Height" value={profile.heightCm && `${profile.heightCm} cm`} />
          <Text size="sm" color="muted">
            Member since {new Date(user.onboardedAt).toLocaleDateString()}
          </Text>
        </Section>
        <Stack spacing={2}>
          <LoadingButton label="Edit profile" action="secondary" icon="user" href="/onboarding" />
          <LoadingButton label="Sign out" action="default" icon="signOut" onPress={handleSignOut} />
        </Stack>
        {__DEV__ ? <DevelopmentSection /> : null}
      </Stack>
      <SignOutModal
        isOpen={signOutWarningText !== null}
        warning={signOutWarningText ?? ""}
        onClose={() => setSignOutWarningText(null)}
        onConfirm={signOutAndClear}
      />
    </Screen>
  );
}

// The one-time "Include jumps" switch, off by default and for the athletic Goal only (#105). It shows the new value
// straight away and goes back if the server refuses it
function IncludeJumps({ on }: { on: boolean }) {
  const { updateUser } = useCurrentUser();
  const { showToast } = useToast();
  const [shown, setShown] = useState(on);
  useEffect(() => setShown(on), [on]);

  const change = async (includeJumps: boolean) => {
    setShown(includeJumps);
    try {
      await updateUser({ profile: { includeJumps } });
    } catch (err) {
      setShown(!includeJumps);
      showToast("Couldn't change jumps", { error: err });
    }
  };

  return (
    <Stack spacing={1}>
      <HStack justify="between" align="center" style={{ minHeight: 44 }}>
        <Text color="muted">Include jumps</Text>
        <Switch value={shown} onValueChange={change} accessibilityLabel="Include jumps" />
      </HStack>
      <Text size="sm" color="muted">
        Two jumps first in 2 Workouts a week, once you've done the squat test. Not with a knee or ankle injury.
      </Text>
    </Stack>
  );
}

// Only in development builds: whether the API and database are reachable, and the components styleguide
function DevelopmentSection() {
  const api = useApi();
  const [status, setStatus] = useState("Checking API…");

  useEffect(() => {
    api("/health")
      .then((json) => {
        const health = HealthResponse.parse(json);
        setStatus(`API ${health.status} · DB ${health.db}`);
      })
      .catch((err: Error) => setStatus(`Error: ${err.message}`));
  }, [api]);

  return (
    <>
      <Divider />
      <Section label="Development">
        <Row label="Status" value={status} />
        <LoadingButton label="Components" action="secondary" icon="settings" href="/profile/styleguide" />
      </Section>
    </>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack spacing={3}>
      <SectionLabel>{label}</SectionLabel>
      {children}
    </Stack>
  );
}

const UNIT_LABELS: Record<WeightUnit, string> = { lb: "lb", kg: "kg" };

// Pounds or kilograms for every load in the app (#126), saved as soon as it's picked
function UnitRow() {
  const { updateUser } = useCurrentUser();
  const unit = useWeightUnit();
  const { showToast } = useToast();
  const [saving, setSaving] = useState<WeightUnit | null>(null);

  const choose = async (choice: WeightUnit) => {
    if (choice === unit || saving) return;
    setSaving(choice);
    try {
      await updateUser({ unit: choice });
    } catch (err) {
      showToast("Couldn't change the unit", { error: err });
    } finally {
      setSaving(null);
    }
  };

  return (
    <HStack justify="between" align="center" spacing={4}>
      <Text color="muted">Weights in</Text>
      <HStack spacing={2}>
        {WeightUnit.options.map((choice) => (
          <Chip
            key={choice}
            label={UNIT_LABELS[choice]}
            selected={(saving ?? unit) === choice}
            onPress={() => choose(choice)}
          />
        ))}
      </HStack>
    </HStack>
  );
}

// A row that opens another screen, in a rounded box: the Exercise library, which was a tab until #159
function LinkRow({ icon, label, href }: { icon: IconName; label: string; href: Href }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(href)}
      style={[styles.linkRow, { backgroundColor: colors.surface, borderColor: colors.line }]}
    >
      <Icon name={icon} size={18} />
      <Text weight="semiBold" style={{ flex: 1 }}>
        {label}
      </Text>
      <Icon name="chevronRight" color="subtle" size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    minHeight: 56,
    paddingHorizontal: spacing[4],
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

// What the Daily Targets' kcal start from (spec #214 stories 26 and 37), over the Activity Level, the fallback, which
// stays editable under it
function TargetsRow({ targets }: { targets: ProfileTargets }) {
  return (
    <Stack spacing={1}>
      <Row label="Targets" value={targets.value} />
      {targets.note ? (
        <Text size="sm" color="muted">
          {targets.note}
        </Text>
      ) : null}
    </Stack>
  );
}

// The calorie step the user accepted on a Week Summary, with Reset back to the Goal's own percentage (spec #226 story
// 53); absent without one
function CalorieStepRow() {
  const { user, updateUser } = useCurrentUser();
  const { showToast } = useToast();
  const [resetting, setResetting] = useState(false);
  const line = user ? calorieStepLine(user.profile) : null;
  if (!line) return null;

  const reset = async () => {
    setResetting(true);
    try {
      await updateUser({ profile: { kcalPercent: null } });
    } catch (err) {
      showToast("Couldn't reset your calories", { error: err });
    } finally {
      setResetting(false);
    }
  };

  return (
    <HStack justify="between" spacing={4}>
      <Text color="muted">Calories</Text>
      <HStack spacing={2} style={{ flexShrink: 1, alignItems: "center" }}>
        <Text weight="semiBold" style={{ flexShrink: 1, textAlign: "right" }}>
          {line}
        </Text>
        <LoadingButton label="Reset" size="sm" action="secondary" variant="link" loading={resetting} onPress={reset} />
      </HStack>
    </HStack>
  );
}

function Row({ label, value }: { label: string; value?: string | number }) {
  return (
    <HStack justify="between" spacing={4}>
      <Text color="muted">{label}</Text>
      <Text weight="semiBold" style={{ flexShrink: 1, textAlign: "right" }}>
        {value || "—"}
      </Text>
    </HStack>
  );
}
