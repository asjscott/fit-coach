import {
  historyByWeek,
  summarizeWorkout,
  weeklyVolume,
  withPending,
  type HistoryEntry,
  type HistoryWeek,
} from "@fit/engines";
import type { Activity, Workout } from "@fit/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, SectionList, StyleSheet, View } from "react-native";
import { useServerNotAnswering } from "@/api";
import { Alert, AlertText } from "@/components/alert";
import { Loading } from "@/components/loading";
import { Ring } from "@/components/ring";
import { Screen } from "@/components/screen";
import { Spinner } from "@/components/spinner";
import { Text } from "@/components/text";
import { useCurrentUser, useWeightUnit } from "@/features/user/current-user-provider";
import { activityKcalLine, activityLine } from "@/features/activities/activity-form";
import { ActivityModal, type EditedActivity } from "@/features/activities/components/activity-modal";
import { spacing, useTheme } from "@/theme";
import { durationLabel, recoveryWorkoutLabel, relativeDateLabel, setsLabel, volumeLabel, weekLabel } from "../format";
import { useHistory } from "../history-provider";
import { useRefreshHistory } from "../hooks/use-refresh-history";
import { exerciseName } from "../library";
import { useLogbook } from "../logbook-provider";
import { WeeklyVolumeBars } from "../components/weekly-volume-bars";

type Row = Workout & { isPending: boolean };
type ListedActivity = Activity & { isPending: boolean };
type Entry = HistoryEntry<Row, ListedActivity>;

const entryKey = (entry: Entry) => (entry.kind === "workout" ? entry.workout.id : `activity-${entry.activity.id}`);

const exerciseNames = (workout: Workout) => workout.workoutExercises.map(({ slug }) => exerciseName(slug)).join(", ");

export default function HistoryView() {
  const { workouts, activities, error, isLoading, isLoadingMore, loadMore } = useHistory();
  const { pending, pendingActivities } = useLogbook();
  const [editing, setEditing] = useState<EditedActivity | null>(null);
  const daysPerWeek = useCurrentUser().user?.profile.daysPerWeek;
  useRefreshHistory();
  const serverNotAnswering = useServerNotAnswering();

  if (isLoading && !pending.length && !pendingActivities.length) return <Loading message="Loading History..." />;

  const isOffline = !workouts && !!error;
  const rows: Row[] = withPending(pending, workouts);
  const now = new Date();
  // Spec #246 story 39 (#247): Activities among the Workouts by date, Pending ones too
  const listedActivities: ListedActivity[] = withPending(pendingActivities, workouts ? activities : null);
  const weeks = historyByWeek(rows, listedActivities).map((week) => ({ ...week, data: week.entries }));

  return (
    <Screen padded={false} scroll="content" edges={["bottom"]}>
      <SectionList
        sections={weeks}
        keyExtractor={entryKey}
        contentContainerStyle={{ padding: spacing[5], paddingBottom: spacing[8] }}
        stickySectionHeadersEnabled={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          isOffline ? (
            <Alert action="muted">
              <AlertText>
                {serverNotAnswering
                  ? "Showing only what's on this phone. Fit Coach isn't answering, so the rest of your History can't load just now."
                  : "Showing only what's on this phone. The rest of your History needs a connection."}
              </AlertText>
            </Alert>
          ) : workouts && rows.length ? (
            // Only once History has loaded, so the weeks' totals are whole
            <>
              {error ? <Text color="danger">{error}</Text> : null}
              <WeeklyVolumeBars weeks={weeklyVolume(rows, now)} />
            </>
          ) : error ? (
            <Text color="danger">{error}</Text>
          ) : undefined
        }
        renderSectionHeader={({ section }) => <WeekHeader week={section} daysPerWeek={daysPerWeek} now={now} />}
        renderItem={({ item }) =>
          item.kind === "workout" ? (
            <WorkoutRow workout={item.workout} now={now} />
          ) : (
            <ActivityHistoryRow activity={item.activity} now={now} onPress={() => setEditing(item.activity)} />
          )
        }
        ListFooterComponent={isLoadingMore || isLoading ? <Spinner /> : undefined}
        ListEmptyComponent={
          error || isLoading ? undefined : (
            <Text color="muted" style={{ marginTop: spacing[2] }}>
              Nothing yet. Finished Workouts and logged Activities show up here.
            </Text>
          )
        }
      />
      {editing ? <ActivityModal editing={editing} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

// "This week" with a ring, and "2 of 4 Workouts · 6,420 kg" against the user's days per week
function WeekHeader({
  week,
  daysPerWeek,
  now,
}: {
  week: HistoryWeek<Row, ListedActivity>;
  daysPerWeek?: number;
  now: Date;
}) {
  const unit = useWeightUnit();
  const n = week.workoutCount;
  const count = daysPerWeek ? `${n} of ${daysPerWeek} Workouts` : `${n} ${n === 1 ? "Workout" : "Workouts"}`;
  return (
    <View style={styles.weekHeader}>
      {daysPerWeek ? (
        // Green once the week's target is met, as the Week Summary card's ring is
        <Ring
          done={week.workoutCount}
          target={daysPerWeek}
          color={week.workoutCount >= daysPerWeek ? "success" : "accent"}
        />
      ) : null}
      <View style={{ flex: 1 }}>
        <Text size="lg" weight="bold" accessibilityRole="header">
          {weekLabel(week.start, now)}
        </Text>
        <Text size="sm" color="muted">
          {count} · {volumeLabel(week.volumeKg, unit)} {unit}
        </Text>
      </View>
    </View>
  );
}

// When, which Exercises, and the Workout's Volume, Sets and duration; a Pending Workout says it's waiting to sync
function WorkoutRow({ workout, now }: { workout: Row; now: Date }) {
  const unit = useWeightUnit();
  const { colors } = useTheme();
  const summary = summarizeWorkout(workout);
  const recoveryLabel = recoveryWorkoutLabel(workout);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/workouts/[id]", params: { id: workout.id } })}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: colors.line },
        pressed && { backgroundColor: colors.raised },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight="semiBold">{relativeDateLabel(workout.startedAt, now)}</Text>
        {recoveryLabel ? <Text size="sm">{recoveryLabel}</Text> : null}
        <Text size="sm" color="muted" numberOfLines={1}>
          {exerciseNames(workout)}
        </Text>
        {workout.isPending ? (
          <Text size="xs" weight="semiBold" color="muted">
            Waiting to sync
          </Text>
        ) : null}
        {workout.prs?.length ? (
          <Text size="xs" weight="semiBold" color="success">
            {workout.prs.length === 1 ? "New PR" : `${workout.prs.length} new PRs`}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text size="xl" weight="bold">
          {volumeLabel(summary.volumeKg, unit)}
          <Text size="sm" color="muted">
            {` ${unit}`}
          </Text>
        </Text>
        <Text size="sm" color="muted">
          {setsLabel(summary.sets)} · {durationLabel(workout)}
        </Text>
      </View>
    </Pressable>
  );
}

// When, and "Run · 45 min · Moderate"; it opens the sheet to edit or delete it. A Pending one says it's waiting to sync
function ActivityHistoryRow({ activity, now, onPress }: { activity: ListedActivity; now: Date; onPress: () => void }) {
  const { colors } = useTheme();
  // Its estimated kcal, from the latest Weigh-in (#250)
  const kcal = activityKcalLine(activity, useCurrentUser().user?.profile.weightKg);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the Activity to edit or delete it"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: colors.line },
        pressed && { backgroundColor: colors.raised },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight="semiBold">{relativeDateLabel(activity.endedAt, now)}</Text>
        <Text size="sm">{kcal ? `${activityLine(activity)} · ${kcal}` : activityLine(activity)}</Text>
        {activity.isPending ? (
          <Text size="xs" weight="semiBold" color="muted">
            Waiting to sync
          </Text>
        ) : null}
      </View>
      <Text size="sm" color="muted">
        Activity
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  weekHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    marginTop: spacing[7],
    marginBottom: spacing[3],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[4],
    minHeight: 64,
    paddingVertical: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
