import {
  canEndWorkout,
  cardOf,
  guidedPlace,
  isGuidedWorkout,
  nextPlannedExercise,
  nextStep,
  setCount,
  setsDoneOfPlanned,
  supersetGroups,
  supersetTurn,
  NO_EQUIPMENT,
  WARM_UP_MINUTES,
  warmUpMoves,
  workoutCards,
  workoutVolume,
} from "@fit/engines";
import type { InProgressWorkout } from "@fit/shared";
import { Stack as NavStack, router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ConfirmModal } from "@/components/choice-modal";
import { Icon } from "@/components/icons";
import { KeyboardAwareScrollView } from "@/components/keyboard-aware-scroll-view";
import { LoadingButton } from "@/components/loading-button";
import { OverflowMenu, type OverflowMenuItem } from "@/components/overflow-menu";
import { Pressable } from "@/components/pressable";
import { Screen } from "@/components/screen";
import { SectionLabel } from "@/components/section-label";
import { Stack } from "@/components/stack";
import { Stat } from "@/components/stat";
import { Text } from "@/components/text";
import { useToast } from "@/contexts/toast-context";
import { useCurrentUser, usePrimaryEquipmentProfile, useWeightUnit } from "@/features/user/current-user-provider";
import { useNow } from "@/hooks/use-now";
import { fonts, spacing, useTheme } from "@/theme";
import { errorMessage } from "@/utils/error-message";
import { CardPager, cardLabel } from "../components/card-pager";
import { CurrentExerciseBox, type NextAction } from "../components/current-exercise-box";
import { GuidedScreen } from "../components/guided-screen";
import { HoldScreen } from "../components/hold-screen";
import { RestScreen } from "../components/rest-screen";
import { RestTimer } from "../components/rest-timer";
import { SupersetBox } from "../components/superset-box";
import { WorkoutExerciseRow } from "../components/workout-exercise-row";
import { useCurrentWorkoutExercise } from "../current-workout-exercise";
import { elapsedClockLabel, relativeDateLabel, supersetLetter, timeLabel, volumeLabel } from "../format";
import { useHasEnded } from "../hooks/use-has-ended";
import { useLeaveWorkout } from "../hooks/use-leave-workout";
import { useStartWorkout } from "../hooks/use-open-workout";
import { exerciseName } from "../library";
import { useLogbook } from "../logbook-provider";
import { useWarmUp } from "../warm-up-provider";
import { WarmUpScreen } from "../components/warm-up-screen";

// The In-progress Workout, laid out for logging between sets (#239): one full-screen card per Exercise (a superset pair
// on one), swiped between, under a top bar with the time, Sets done of planned and a minimised rest, and End workout,
// which works on the last card. Add exercise and Discard workout sit in the top bar's ⋯ menu. A Recovery Workout keeps
// its list, with the current Exercise open in a box and the others collapsed to rows, for its guided flow (#200)
export default function WorkoutView() {
  const { workout } = useLogbook();
  const hasEnded = useHasEnded(workout);

  // Finished or discarded: blank until the navigation away lands
  if (hasEnded) return <Screen edges={["bottom"]}>{null}</Screen>;
  if (!workout) return <NoWorkout />;
  return <InProgress workout={workout} />;
}

function InProgress({ workout }: { workout: InProgressWorkout }) {
  const { colors } = useTheme();
  const { discard, testProgress, skipTest, rest, minimizeRest, startGuide } = useLogbook();
  const primaryEquipment = usePrimaryEquipmentProfile();
  const { showToast } = useToast();
  const leaveWorkout = useLeaveWorkout();
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const { offersWarmUp } = useWarmUp();

  const { workoutExercises } = workout;
  const tests = workout.assessment && primaryEquipment ? testProgress(workout, primaryEquipment) : undefined;
  const [currentId, choose] = useCurrentWorkoutExercise(
    workoutExercises.map((we) => we.id),
    tests?.nextTestId ?? nextPlannedExercise(workoutExercises),
  );
  // On the warm-up card while it's offered, until a swipe or a dot leaves it, or another Exercise becomes current (one
  // just added)
  const [warmUpCard, setWarmUpCard] = useState({ on: true, currentId });
  if (warmUpCard.currentId !== currentId) setWarmUpCard({ on: false, currentId });
  const onWarmUpCard = warmUpCard.on;
  const setOnWarmUpCard = (on: boolean) => setWarmUpCard({ on, currentId });
  // Where Log extra set opened the steppers, until a Set of it is logged or deleted, or another Exercise is chosen
  const [extra, setExtra] = useState<{ id: string; loggedSets: number } | null>(null);
  const loggedSets = (id: string) => workoutExercises.find((we) => we.id === id)?.sets.length ?? 0;
  if (extra && (extra.id !== currentId || extra.loggedSets !== loggedSets(extra.id))) setExtra(null);

  // What moves on from an Exercise, leaving any rest as a bar: an Assessment Workout's next test, else its next step
  const nextAfter = (id: string): NextAction | undefined => {
    const { nextTestId } = tests ?? {};
    if (nextTestId) return { label: "Next test", as: "test", onPress: () => choose(nextTestId) };
    const step = nextStep(workout, id);
    if (!step) return undefined;
    const action = {
      label: step.to === "finish" ? "Finish workout" : "Next exercise",
      onPress: () => {
        minimizeRest();
        if (step.to === "finish") router.push("/workout/finish");
        else choose(step.id);
      },
    };
    if (!step.main) return { ...action, as: "secondary" };
    const onLogExtra = () => {
      minimizeRest();
      choose(id);
      setExtra({ id, loggedSets: loggedSets(id) });
    };
    return { ...action, as: "main", onLogExtra };
  };
  // Log extra set's steppers make the step secondary
  const nextFor = (id: string): NextAction | undefined => {
    const step = nextAfter(id);
    return extra?.id === id && step ? { ...step, as: "secondary" } : step;
  };
  const next = currentId === null ? undefined : nextFor(currentId);
  // A rest is after an Exercise's Set whichever is current now
  const nextAfterRest = rest && !workout.assessment ? nextAfter(rest.afterId) : undefined;
  // The next test once this one is skipped too
  const skip = async (id: string) => {
    const skipped = await skipTest(id);
    const { nextTestId } = primaryEquipment ? testProgress(skipped, primaryEquipment) : {};
    if (nextTestId) choose(nextTestId);
  };
  // The way into the guided flow when it isn't running, while a hold is left
  const guided = isGuidedWorkout(workout) ? guidedPlace(workout, { skips: {} }) : undefined;
  const groups = supersetGroups(workoutExercises);
  const pairs = groups.filter((group) => group.length === 2);
  const menu: OverflowMenuItem[] = [
    // An Assessment Workout's tests are fixed
    ...(workout.assessment ? [] : [{ label: "Add exercise", onPress: () => router.push("/workout/add-exercise") }]),
    { label: "Discard workout", destructive: true, onPress: () => setConfirmingDiscard(true) },
  ];
  const timers = (
    <>
      <HoldScreen workout={workout} />
      <GuidedScreen />
      <RestScreen workout={workout} next={nextAfterRest} />
      <ConfirmModal
        isOpen={confirmingDiscard}
        title="Discard Workout?"
        message="Everything you've logged in this Workout will be deleted. This can't be undone."
        confirmLabel="Discard"
        onCancel={() => setConfirmingDiscard(false)}
        onConfirm={async () => {
          try {
            await discard();
            setConfirmingDiscard(false);
            leaveWorkout();
          } catch (err) {
            showToast(`Couldn't discard: ${errorMessage(err)}`, { error: err });
          }
        }}
      />
    </>
  );

  if (!guided) {
    const cards = workoutCards(workoutExercises);
    // The warm-up's card comes first, until it's done or skipped (#240)
    const warmUpFirst = offersWarmUp(workout) ? 1 : 0;
    const index = warmUpFirst && onWarmUpCard ? 0 : cardOf(cards, currentId) + warmUpFirst;
    const total = cards.length + warmUpFirst;
    const membersOf = (ids: readonly string[]) =>
      ids.flatMap((id) => workoutExercises.filter((workoutExercise) => workoutExercise.id === id));
    const renderCard = (at: number) => {
      if (warmUpFirst && at === 0) return <WarmUpCard workout={workout} />;
      const i = at - warmUpFirst;
      const [workoutExercise, partner] = membersOf(cards[i] ?? []);
      if (!workoutExercise) return null;
      return (
        <KeyboardAwareScrollView contentContainerStyle={styles.cardContent}>
          {partner ? (
            <SupersetBox
              pair={[workoutExercise, partner]}
              letter={supersetLetter(pairs.findIndex(([first]) => first?.id === workoutExercise.id))}
              currentId={
                [workoutExercise.id, partner.id].includes(currentId ?? "") ? (currentId ?? "") : workoutExercise.id
              }
              onChoose={choose}
              next={nextFor(currentId === partner.id ? partner.id : workoutExercise.id)}
            />
          ) : (
            <CurrentExerciseBox
              workoutExercise={workoutExercise}
              position={i}
              count={cards.length}
              next={nextFor(workoutExercise.id)}
              onSkipTest={() => skip(workoutExercise.id)}
            />
          )}
        </KeyboardAwareScrollView>
      );
    };
    // A swipe or a dot shows a card: the warm-up, or its Exercise, or the pair's whose turn it is
    const show = (at: number) => {
      setOnWarmUpCard(warmUpFirst === 1 && at === 0);
      const ids = cards[at - warmUpFirst] ?? [];
      const turn = supersetTurn(membersOf(ids));
      const id = turn?.id ?? ids[0];
      if (id) choose(id);
    };

    return (
      <Screen padded={false} scroll="content" edges={["bottom"]}>
        <NavStack.Screen
          options={{
            headerTitle: () => <TopBarTitle workout={workout} />,
            headerRight: () => <OverflowMenu label="Workout actions" items={menu} />,
          }}
        />
        <MinimisedRest />
        {total === 0 ? (
          <View style={styles.cardContent}>
            <Text color="muted" style={styles.empty}>
              Add an Exercise to start logging Sets.
            </Text>
            <LoadingButton
              label="Add exercise"
              icon="plus"
              action="secondary"
              onPress={() => router.push("/workout/add-exercise")}
            />
          </View>
        ) : (
          <CardPager
            count={total}
            index={index}
            onIndexChange={show}
            renderCard={renderCard}
            labelOf={(at) => (warmUpFirst && at === 0 ? "Warm-up" : cardLabel(at - warmUpFirst, cards.length))}
          />
        )}
        <View style={[styles.footer, { borderTopColor: colors.line, backgroundColor: colors.bg }]}>
          {/* The main button once every test is done; ending early stays possible (untested Patterns) */}
          <LoadingButton
            label="End workout"
            action={tests?.allDone ? "primary" : "secondary"}
            disabled={!canEndWorkout(total, index)}
            onPress={() => {
              minimizeRest();
              router.push("/workout/finish");
            }}
            fullWidth
          />
        </View>
        {timers}
        <WarmUpScreen />
      </Screen>
    );
  }

  return (
    <Screen padded={false} scroll="content" edges={["bottom"]}>
      <NavStack.Screen
        options={{
          headerTitle: () => (
            <WorkoutTitle title={workoutTitle(workout)} startedAt={workout.startedAt} pastStart={workout.pastStart} />
          ),
          headerRight: () => (
            <OverflowMenu label="Workout actions" items={menu.filter(({ destructive }) => destructive)} />
          ),
        }}
      />
      <KeyboardAwareScrollView contentContainerStyle={styles.content}>
        <WorkoutStats workout={workout} />
        <View>
          {workoutExercises.length === 0 ? (
            <Text color="muted" style={styles.empty}>
              Add an Exercise to start logging Sets.
            </Text>
          ) : null}
          {groups.map((group) => {
            const [workoutExercise, partner] = group;
            if (!workoutExercise) return null;
            if (partner) {
              const letter = supersetLetter(pairs.indexOf(group));
              const pair = [workoutExercise, partner] as const;
              return pair.some(({ id }) => id === currentId) ? (
                <View key={workoutExercise.id} style={styles.current}>
                  <SupersetBox pair={pair} letter={letter} currentId={currentId ?? ""} onChoose={choose} next={next} />
                </View>
              ) : (
                <View key={workoutExercise.id} style={[styles.pairRows, { borderLeftColor: colors.accent }]}>
                  {pair.map((member) => (
                    <WorkoutExerciseRow
                      key={member.id}
                      workoutExercise={member}
                      position={workoutExercises.indexOf(member)}
                      onPress={() => choose(member.id)}
                    />
                  ))}
                </View>
              );
            }
            const i = workoutExercises.indexOf(workoutExercise);
            return workoutExercise.id === currentId ? (
              <View key={workoutExercise.id} style={styles.current}>
                <CurrentExerciseBox
                  workoutExercise={workoutExercise}
                  position={i}
                  count={workoutExercises.length}
                  next={next}
                  onSkipTest={() => skip(workoutExercise.id)}
                />
              </View>
            ) : (
              <WorkoutExerciseRow
                key={workoutExercise.id}
                workoutExercise={workoutExercise}
                position={i}
                onPress={() => choose(workoutExercise.id)}
              />
            );
          })}
        </View>
        {/* An Assessment Workout's tests are fixed */}
        {workout.assessment ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add exercise"
            onPress={() => router.push("/workout/add-exercise")}
            style={[styles.addRow, { borderColor: colors.line }]}
          >
            <Icon name="plus" color="accent" size={22} />
            <Text color="accent" style={styles.addLabel}>
              Add exercise
            </Text>
          </Pressable>
        )}
      </KeyboardAwareScrollView>
      <View style={[styles.footer, { borderTopColor: colors.line, backgroundColor: colors.bg }]}>
        <RestTimer />
        {guided?.current ? (
          <LoadingButton
            label={guided.done > 0 ? "Continue holds" : "Start holds"}
            onPress={startGuide}
            fullWidth
            style={styles.guide}
          />
        ) : null}
        {/* Finish is the main button once every test is done; finishing early stays possible (untested Patterns) */}
        <LoadingButton
          label="Finish"
          action={tests?.allDone ? "primary" : "secondary"}
          href="/workout/finish"
          fullWidth
        />
      </View>
      {timers}
    </Screen>
  );
}

// The top bar's title (#239): the time so far, ticking, or the day a past Workout is logged for, over Sets done of
// planned ("Sets 7 of 18"), or Sets done with no plan
function TopBarTitle({ workout }: { workout: InProgressWorkout }) {
  const { done, planned } = setsDoneOfPlanned(workout);
  const sets = planned === undefined ? `Sets ${done}` : `Sets ${done} of ${planned}`;
  return (
    <View style={styles.title}>
      {workout.pastStart ? (
        <Text style={styles.titleText}>{`Done ${relativeDateLabel(workout.pastStart)}`}</Text>
      ) : (
        <ElapsedTitle startedAt={workout.startedAt} />
      )}
      <Text size="xs" color="muted">
        {workout.assessment ? `${workoutTitle(workout)} · ${sets}` : sets}
      </Text>
    </View>
  );
}

function ElapsedTitle({ startedAt }: { startedAt: string }) {
  const now = useNow();
  const clock = elapsedClockLabel(now - Date.parse(startedAt));
  return (
    <Text accessibilityRole="header" accessibilityLabel={`Elapsed ${clock}`} style={[styles.titleText, styles.clock]}>
      {clock}
    </Text>
  );
}

// A minimised rest, fixed under the top bar while the cards swipe and scroll
function MinimisedRest() {
  const { rest } = useLogbook();
  const { colors } = useTheme();
  if (!rest || rest.expanded) return null;
  return (
    <View style={[styles.restBar, { borderBottomColor: colors.line }]}>
      <RestTimer />
    </View>
  );
}

// An old A or B in progress still says which
const workoutTitle = ({ assessment }: InProgressWorkout) =>
  assessment === undefined ? "Workout" : assessment === "single" ? "Assessment" : `Assessment ${assessment}`;

// "Workout" (or "Assessment") over its start time, in the header, or the earlier day it's logged for (#129)
function WorkoutTitle({ title, startedAt, pastStart }: { title: string; startedAt: string; pastStart?: string }) {
  return (
    <View style={styles.title}>
      <Text accessibilityRole="header" style={styles.titleText}>
        {title}
      </Text>
      <Text size="xs" color="muted">
        {pastStart ? `Done ${relativeDateLabel(pastStart)}` : `Started ${timeLabel(startedAt)}`}
      </Text>
    </View>
  );
}

// Elapsed (ticking), Sets and Volume so far. A Workout logged afterwards has no Elapsed: its title says its day, and
// its times are set on Finish (#144)
function WorkoutStats({ workout }: { workout: InProgressWorkout }) {
  const unit = useWeightUnit();
  return (
    <View style={styles.stats}>
      {workout.pastStart ? null : <ElapsedStat startedAt={workout.startedAt} />}
      <Stat size="3xl" value={String(setCount(workout))} label="Sets" />
      <Stat size="3xl" value={volumeLabel(workoutVolume(workout), unit)} unit={unit} label="Volume" />
    </View>
  );
}

// How long the Workout has run, ticking
function ElapsedStat({ startedAt }: { startedAt: string }) {
  const now = useNow();
  return <Stat size="3xl" value={elapsedClockLabel(now - Date.parse(startedAt))} label="Elapsed" />;
}

// Reached with no Workout in progress, e.g. by reloading on web after finishing
function NoWorkout() {
  const { startWorkout, starting } = useStartWorkout();
  return (
    <Screen edges={["bottom"]}>
      <Stack spacing={4}>
        <Text color="muted">No Workout in progress.</Text>
        <LoadingButton label="Start workout" icon="plus" loading={starting} onPress={startWorkout} />
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing[5], paddingBottom: spacing[8] },
  cardContent: { padding: spacing[5], paddingBottom: spacing[8] },
  clock: { fontVariant: ["tabular-nums"] },
  warmUpTitle: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30 },
  restBar: { paddingHorizontal: spacing[5], paddingTop: spacing[3], borderBottomWidth: StyleSheet.hairlineWidth },
  title: { alignItems: "center" },
  titleText: { fontFamily: fonts.semiBold },
  stats: { flexDirection: "row", gap: spacing[3], marginBottom: spacing[5] },
  empty: { paddingVertical: spacing[4] },
  current: { marginVertical: spacing[3] },
  // A superset that isn't current: its two rows, marked as a pair
  pairRows: { borderLeftWidth: 3, paddingLeft: spacing[2] },
  addRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  addLabel: { fontFamily: fonts.semiBold },
  guide: { marginBottom: spacing[3] },
  footer: { paddingHorizontal: spacing[5], paddingVertical: spacing[3], borderTopWidth: StyleSheet.hairlineWidth },
});

// The warm-up's card (#240): about 5 minutes of moving moves for this Workout's Patterns, started hands-free or skipped
// in one tap. Either way, once it's over the card goes
function WarmUpCard({ workout }: { workout: InProgressWorkout }) {
  const { startWarmUp, endWarmUp } = useWarmUp();
  const primaryEquipment = usePrimaryEquipmentProfile();
  const injuries = useCurrentUser().user?.profile.injuries ?? [];
  const moves = warmUpMoves({
    slugs: workout.workoutExercises.map(({ slug }) => slug),
    equipmentProfile: primaryEquipment ?? NO_EQUIPMENT,
    injuries,
  });
  return (
    <KeyboardAwareScrollView contentContainerStyle={styles.cardContent}>
      <Stack spacing={4}>
        <Stack spacing={1}>
          <SectionLabel color="accent">Before you start</SectionLabel>
          <Text accessibilityRole="header" style={styles.warmUpTitle}>
            {`Warm up · ${WARM_UP_MINUTES} min`}
          </Text>
          <Text color="muted">Moving warm-up moves for today&apos;s Workout, timed for you. Nothing is logged.</Text>
        </Stack>
        <Stack spacing={1}>
          {moves.map(({ slug }) => (
            <Text key={slug}>{exerciseName(slug)}</Text>
          ))}
        </Stack>
        <LoadingButton label="Start warm-up" onPress={() => startWarmUp(workout.id, moves)} fullWidth />
        <LoadingButton label="Skip" action="secondary" onPress={() => endWarmUp(workout.id)} fullWidth />
      </Stack>
    </KeyboardAwareScrollView>
  );
}
