import {
  assessmentOffer,
  finishedToday,
  lastWorkout,
  offerKey,
  thisWeek,
  weeklyStreak,
  withPending,
} from "@fit/engines";
import type { RestDayReason } from "@fit/engines";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useServerNotAnswering } from "@/api";
import { Divider } from "@/components/divider";
import { LoadingButton } from "@/components/loading-button";
import { Screen } from "@/components/screen";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { useChosenTests } from "@/features/assessment/hooks/use-chosen-tests";
import { useAssessmentResults } from "@/features/assessment/hooks/use-assessment-results";
import { useCurrentUser, useTimeZone, useWeightUnit } from "@/features/user/current-user-provider";
import { ForgottenWorkoutModal } from "@/features/workouts/components/forgotten-workout-modal";
import { ActivityModal } from "@/features/activities/components/activity-modal";
import { PastWorkoutSheet } from "@/features/workouts/components/past-workout-sheet";
import { elapsedLabel, estimatedTimeLabel } from "@/features/workouts/format";
import { useHistory } from "@/features/workouts/history-provider";
import {
  useResumeWorkout,
  useStartPlannedWorkout,
  useStartPastWorkout,
  useStartRecoveryWorkout,
  useStartWorkout,
} from "@/features/workouts/hooks/use-open-workout";
import { useRefreshHistory } from "@/features/workouts/hooks/use-refresh-history";
import { useLogbook } from "@/features/workouts/logbook-provider";
import { CoachSummaryCard } from "@/features/nutrition/components/coach-summary-card";
import { DayRings } from "@/features/nutrition/components/day-rings";
import { WeighInReminderRow } from "@/features/nutrition/components/weigh-in-reminder-row";
import { useDay } from "@/features/nutrition/hooks/use-day";
import { showsWeighInReminder } from "@/features/nutrition/weigh-in";
import { TellTheCoachBox } from "@/features/tell-the-coach/components/tell-the-coach-box";
import { spacing } from "@/theme";
import { ActivityLevelCard } from "../components/activity-level-card";
import { AssessmentCard, AssessmentSection } from "../components/assessment-section";
import { LastWorkoutSection } from "../components/last-workout-section";
import { MobilitySheet } from "../components/mobility-sheet";
import { PlannedWorkoutSheet } from "../components/planned-workout-sheet";
import { PrNote } from "../components/pr-note";
import { RecoveryLinks } from "../components/recovery-links";
import { ThisWeekSection } from "../components/this-week-section";
import { TomorrowCard } from "../components/tomorrow-card";
import { TodayCard, TodayCardLink } from "../components/today-card";
import { WeekSummaryCard } from "../components/week-summary-card";
import { CheckInCard } from "../components/check-in-card";
import { DaySummaryReceipt } from "../components/day-summary-receipt";
import { daySummary } from "../day-summary";
import { useActivityLevelPrompt } from "../hooks/use-activity-level-prompt";
import { useRenderOnForeground } from "../hooks/use-render-on-foreground";
import { useCheckIn } from "../hooks/use-check-in";
import { useDaysWorkout } from "../hooks/use-days-workout";
import { useDismissedOffer } from "../hooks/use-dismissed-offer";
import { usePlannedWorkout } from "../hooks/use-planned-workout";
import { usePrNote } from "../hooks/use-pr-note";
import { useWeekSummaryCard } from "../hooks/use-week-summary-card";
import { lastWeekLink } from "../week-summary-card";
import { planReasonLines } from "../plan-reasons";
import {
  showsCheckIn,
  streakBadge,
  todayCard,
  todayLoggedLine,
  todayPlan,
  todayPlanLine,
  todayRestDay,
  todayState,
} from "../today-status";

// A Workout not logged live, so it doesn't look like a skip (#129)
const LOG_PAST = "Log a past workout";

const WHY_REST: Record<RestDayReason, string> = {
  "days-per-week-reached": "You've reached your days per week.",
  "trained-today": "You've trained today.",
  "trained-yesterday": "You trained yesterday, and this week's Workouts still fit.",
};

// The training hub: one card for what the day calls for, then this week against the user's days per week, and the last
// Workout. Everything about the next Workout itself is a tap away in its sheet
export default function TodayView() {
  const logbook = useLogbook();
  const { startWorkout, starting } = useStartWorkout();
  const { startPlannedWorkout, startingPlan } = useStartPlannedWorkout();
  const { startRecoveryWorkout } = useStartRecoveryWorkout();
  const { startPastWorkout } = useStartPastWorkout();
  const [pastSheetIsOpen, setPastSheetIsOpen] = useState(false);
  const [activityIsOpen, setActivityIsOpen] = useState(false);
  const { resumeWorkout, forgotten, setForgotten } = useResumeWorkout();
  const { isLoaded, isStale, pending, pendingActivities, syncing } = logbook;
  const { workouts, activities, error } = useHistory();
  const serverNotAnswering = useServerNotAnswering();
  const { user } = useCurrentUser();
  const daysPerWeek = user?.profile.daysPerWeek;
  const unit = useWeightUnit();
  const timeZone = useTimeZone();
  const { results: latestAssessment } = useAssessmentResults();
  const { plannedWorkout: latestPlan, stale: planIsStale } = usePlannedWorkout();
  const { dismissed, dismiss } = useDismissedOffer();
  const tests = useChosenTests();
  const [sheetIsOpen, setSheetIsOpen] = useState(false);
  // When the Mobility sheet was opened, or null while it's closed
  const [mobilityOpenedAt, setMobilityOpenedAt] = useState<Date | null>(null);
  const prNote = usePrNote();
  const { day, refresh: refreshDay } = useDay();
  const activityPrompt = useActivityLevelPrompt();
  const weekSummary = useWeekSummaryCard();
  useRefreshHistory();
  useRenderOnForeground();

  const plan = todayPlan({
    isLoaded,
    workoutInProgress: !!logbook.workout,
    hasPlan: !!latestPlan,
    stale: planIsStale,
    syncing,
  });
  const plannedWorkout = plan === "planned" ? latestPlan : null;
  const { checkIn, state: checkInState, keep: keepCheckIn } = useCheckIn();
  const { today, clearChoices } = useDaysWorkout(plannedWorkout, checkIn);

  // A forgotten Workout must be finished or discarded before the user carries on
  useEffect(() => {
    if (isLoaded) isStale().then(setForgotten, () => {});
  }, [isLoaded, isStale, setForgotten]);

  const handleManual = async () => {
    if (await startWorkout()) router.push("/workout");
  };

  // A Manual Workout logged afterwards, for an earlier day (#129)
  const handleStartPast = async (pastStart: Date) => {
    if (await startPastWorkout(pastStart)) router.push("/workout");
  };

  const handleMobility = () => setMobilityOpenedAt(new Date());

  // Leaves the plan as it is: the Recovery Workout links to none, so the plan is offered again afterwards
  const handleWalkAndMobility = async () => {
    if (await startRecoveryWorkout()) router.push("/workout");
  };

  const handleStartPlan = async () => {
    if (today && (await startPlannedWorkout(today))) {
      clearChoices();
      router.push("/workout");
    }
  };

  // The same Workouts as History: Pending ones, then those loaded from the server (none offline, ADR 0001)
  const now = new Date();
  const all = withPending(pending, workouts);
  // Activities count only toward the week's Conditioning Minutes, Pending ones too (#99)
  const allActivities = withPending(pendingActivities, workouts ? activities : null);
  const week = thisWeek(all, now, daysPerWeek, allActivities);
  const last = lastWorkout(all);
  const state = todayState({ historyLoaded: workouts !== null, failed: !!error, workoutCount: all.length });
  // Offline only the Pending Workouts are known, which would undercount it
  const streak =
    state === "loaded" && daysPerWeek !== undefined && user?.onboardedAt
      ? weeklyStreak({ workouts: all, daysPerWeek, onboardedAt: user.onboardedAt, now, timeZone })
      : null;
  const badge = streakBadge(streak);
  // "Last week" in This week, until the next Week Summary is due
  const lastWeek = user?.onboardedAt ? lastWeekLink({ now, timeZone, onboardedAt: user.onboardedAt }) : null;
  const openWeekSummary = (monday: string) => router.push({ pathname: "/week-summary", params: { monday } });
  const restDayReason = todayRestDay(plan, all, now, daysPerWeek);
  const finished = finishedToday(all, now);
  const offer =
    dismissed === undefined
      ? null
      : assessmentOffer({
          workouts: all,
          historyLoaded: workouts !== null,
          latestAssessment: latestAssessment && latestAssessment.assessment,
          now,
          tests,
          dismissed,
          // As the server has it, whose Block the deload week is in
          timeZone: user?.timeZone ?? "UTC",
        });
  const leadingOffer = offer?.kind === "start" && plan === "none" && !logbook.workout ? offer : null;
  // Waits for History as the day's card does, so the day isn't summed up from part of it
  const summary =
    state === "loading"
      ? null
      : daySummary({
          now,
          timeZone,
          workouts: all,
          historyLoaded: state !== "offline",
          day,
          restDayToday: restDayReason,
          daysPerWeek,
          plannedWorkout,
        });
  const card = todayCard({
    isLoaded,
    state,
    plan,
    workoutInProgress: !!logbook.workout,
    assessmentFirst: !!leadingOffer,
    finishedToday: finished.length > 0,
    restDay: restDayReason,
    dayFinished: !!summary?.finished,
  });
  const nextWorkout = (action: string) =>
    today ? `Next Workout: ${estimatedTimeLabel(today.estimatedSeconds)} · ${action}` : "";
  const openSheet = () => setSheetIsOpen(true);
  const connectNote = plan === "connect" ? "Connect to plan your next Workout" : null;
  const reasonLines = planReasonLines(plannedWorkout?.reasons, now);

  return (
    <Screen scroll="screen" edges={["top"]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: spacing[3] }}>
        <Text size="sm" weight="semiBold" color="muted">
          {now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
        </Text>
        {badge ? (
          <Text size="sm" weight="semiBold" accessibilityLabel={`${streak}-week streak`}>
            {badge}
          </Text>
        ) : null}
      </View>
      {day ? (
        <View style={{ marginBottom: spacing[4] }}>
          <DayRings
            day={day}
            onPress={() => router.navigate({ pathname: "/food", params: { half: "today" } })}
            pressHint="Opens Food"
          />
        </View>
      ) : null}
      {/* First of the cards, above the Day Summary and the Tomorrow card */}
      {weekSummary ? (
        <View style={{ marginBottom: spacing[4] }}>
          <WeekSummaryCard summary={weekSummary} now={now} onPress={() => openWeekSummary(weekSummary.monday)} />
        </View>
      ) : null}
      {/* A finished day leads with tomorrow, and its receipt, in place of the Nudge */}
      {summary?.finished ? (
        <View style={{ marginBottom: spacing[4], gap: spacing[3] }}>
          {summary.tomorrow ? (
            <TomorrowCard tomorrow={summary.tomorrow} onSeeNextWorkout={today ? openSheet : null} />
          ) : null}
          <DaySummaryReceipt summary={summary} />
        </View>
      ) : null}
      {day && !summary?.finished ? (
        <View style={{ marginBottom: spacing[4] }}>
          <CoachSummaryCard
            day={day}
            onPress={() => router.navigate({ pathname: "/food", params: { half: "ideas" } })}
          />
        </View>
      ) : null}
      {summary && !summary.finished ? (
        <View style={{ marginBottom: spacing[4] }}>
          <DaySummaryReceipt summary={summary} />
        </View>
      ) : null}
      {user &&
      showsWeighInReminder({
        weighInDay: user.profile.weighInDay,
        latestWeighIn: user.latestWeighIn,
        now,
        timeZone,
      }) ? (
        <View style={{ marginBottom: spacing[4] }}>
          <WeighInReminderRow />
        </View>
      ) : null}
      {/* Only with the day, since it logs into it; it hides itself without a Gemini key on the API */}
      {day ? <TellTheCoachBox onLogged={refreshDay} style={{ marginBottom: spacing[4] }} /> : null}
      {activityPrompt.asks ? (
        <View style={{ marginBottom: spacing[4] }}>
          <ActivityLevelCard onSkip={activityPrompt.skip} />
        </View>
      ) : null}
      {prNote.shown.length ? (
        <View style={{ marginBottom: spacing[3] }}>
          <PrNote shown={prNote.shown} now={now} onDismiss={prNote.dismiss} />
        </View>
      ) : null}
      {card === "loading" ? <Spinner /> : null}
      {card === "resume" && logbook.workout ? (
        <TodayCard
          tone="accent"
          headline="Keep going."
          line={`Started ${elapsedLabel(now.getTime() - Date.parse(logbook.workout.startedAt))} ago`}
        >
          <LoadingButton label="Resume workout" icon="dumbbell" action="inverse" fullWidth onPress={resumeWorkout} />
        </TodayCard>
      ) : null}
      {card === "assessment" && leadingOffer ? (
        <AssessmentCard offer={leadingOffer} onDismiss={() => dismiss(offerKey(leadingOffer))} />
      ) : null}
      {card === "done" ? (
        <TodayCard tone="success" headline="Done for today." line={todayLoggedLine(finished, unit)}>
          {today ? <TodayCardLink label={nextWorkout("Train again")} color="accent" onPress={openSheet} /> : null}
          {connectNote ? <Text color="muted">{connectNote}</Text> : null}
        </TodayCard>
      ) : null}
      {card === "rest" && restDayReason ? (
        <TodayCard
          tone="quiet"
          headline="Rest today."
          line={`${WHY_REST[restDayReason]} You can still train if you want to.`}
        >
          {today ? <TodayCardLink label={nextWorkout("Train anyway")} color="text" onPress={openSheet} /> : null}
          <RecoveryLinks color="text" onMobility={handleMobility} onWalkAndMobility={handleWalkAndMobility} />
          {connectNote ? <Text color="muted">{connectNote}</Text> : null}
        </TodayCard>
      ) : null}
      {card === "ready" && today ? (
        <TodayCard
          tone="accent"
          headline="Time to train."
          line={todayPlanLine(today.plannedExercises, today.estimatedSeconds, today.lighter)}
        >
          {reasonLines.length ? <Text color="onAccent">{reasonLines[0]}</Text> : null}
          {plannedWorkout?.cue ? <Text color="onAccent">{plannedWorkout.cue}</Text> : null}
          <LoadingButton
            label="Start workout"
            icon="dumbbell"
            action="inverse"
            fullWidth
            loading={startingPlan}
            disabled={starting || !today.plannedExercises.length}
            onPress={handleStartPlan}
          />
          <TodayCardLink label="See or change this Workout" color="onAccent" size="sm" onPress={openSheet} />
        </TodayCard>
      ) : null}
      {card === "connect" ? (
        <TodayCard
          tone="quiet"
          headline={plan === "planning" ? "Planning your next Workout." : "Connect to plan your next Workout."}
        />
      ) : null}
      {card === "manual" ? (
        <TodayCard tone="accent" headline="Time to train." line="Add Exercises as you go.">
          <LoadingButton
            label="Start manual workout"
            icon="dumbbell"
            action="inverse"
            fullWidth
            loading={starting}
            onPress={handleManual}
          />
          <TodayCardLink label={LOG_PAST} color="onAccent" size="sm" onPress={() => setPastSheetIsOpen(true)} />
        </TodayCard>
      ) : null}
      {/* Every day, plan or no plan, until it's finished; a Rest Day's card has its own */}
      {card === "loading" || card === "resume" || card === "rest" || card === "day-summary" ? null : (
        <View style={{ marginTop: spacing[3], gap: spacing[3] }}>
          <RecoveryLinks
            color="muted"
            size="sm"
            onMobility={handleMobility}
            onWalkAndMobility={handleWalkAndMobility}
          />
        </View>
      )}
      {showsCheckIn({ card, hasDaysWorkout: !!today, checkIn: checkInState }) ? (
        <View style={{ marginTop: spacing[3] }}>
          <CheckInCard onCheckIn={keepCheckIn} />
        </View>
      ) : null}
      {state === "offline" ? (
        <Text size="sm" color="muted" style={{ marginTop: spacing[2] }}>
          {serverNotAnswering
            ? "Can't reach Fit Coach. Workouts save on this phone until it's back."
            : "No connection. Workouts save on this phone until there is."}
        </Text>
      ) : null}
      {state === "loading" ? null : (
        <View style={{ marginTop: spacing[3] }}>
          <ThisWeekSection
            week={week}
            state={state}
            now={now}
            onLastWeek={lastWeek ? () => openWeekSummary(lastWeek) : null}
          />
        </View>
      )}
      {card === "loading" || card === "resume" || card === "manual" ? null : (
        <View style={{ marginTop: spacing[4] }}>
          <LoadingButton
            label="Start manual workout"
            size="md"
            action="secondary"
            variant="outline"
            fullWidth
            loading={starting}
            disabled={startingPlan}
            onPress={handleManual}
          />
          <View style={{ marginTop: spacing[3], alignItems: "center" }}>
            <TodayCardLink label={LOG_PAST} color="muted" size="sm" onPress={() => setPastSheetIsOpen(true)} />
          </View>
        </View>
      )}
      {/* Spec #246 story 1: training outside the app, logged on any day the user isn't mid-Workout */}
      {card === "loading" || card === "resume" ? null : (
        <View style={{ marginTop: spacing[3], alignItems: "center" }}>
          <TodayCardLink label="Log activity" color="muted" size="sm" onPress={() => setActivityIsOpen(true)} />
        </View>
      )}
      {activityIsOpen ? <ActivityModal onClose={() => setActivityIsOpen(false)} /> : null}
      <MobilitySheet openedAt={mobilityOpenedAt} onClose={() => setMobilityOpenedAt(null)} />
      <PastWorkoutSheet isOpen={pastSheetIsOpen} onClose={() => setPastSheetIsOpen(false)} onPick={handleStartPast} />
      {offer && !leadingOffer ? (
        <View style={{ marginTop: spacing[5] }}>
          <AssessmentSection offer={offer} onDismiss={() => dismiss(offerKey(offer))} />
        </View>
      ) : null}
      {state === "loading" ? null : (
        <>
          <Divider spacing={6} />
          <LastWorkoutSection workout={last} isOffline={state === "offline"} now={now} />
        </>
      )}
      {today ? (
        <PlannedWorkoutSheet
          isOpen={sheetIsOpen}
          onClose={() => setSheetIsOpen(false)}
          cue={plannedWorkout?.cue}
          reasons={reasonLines}
          plannedExercises={today.plannedExercises}
          deloadWeek={today.deloadWeek}
          estimatedSeconds={today.estimatedSeconds}
          dropped={today.dropped}
          workoutLength={today.workoutLength}
          onChooseLength={today.chooseLength}
          restChoice={logbook.restChoice}
          onChooseRest={logbook.chooseRest}
          equipment={today.equipment}
          equipmentChoices={today.equipmentChoices}
          onChooseEquipment={today.chooseEquipment}
          onPickAlternative={today.pickAlternative}
          supersets={{ paired: today.paired, off: today.noSupersets, onChooseOff: today.chooseNoSupersets }}
          checkIn={
            checkIn
              ? {
                  ratings: checkIn,
                  onChange: keepCheckIn,
                  lighter: today.lighter,
                  fullWorkout: today.fullWorkout,
                  onChooseFullWorkout: today.chooseFullWorkout,
                }
              : null
          }
          onStart={handleStartPlan}
          onMobility={handleMobility}
          onWalkAndMobility={handleWalkAndMobility}
        />
      ) : null}
      <ForgottenWorkoutModal isOpen={forgotten} onDone={() => setForgotten(false)} />
    </Screen>
  );
}
