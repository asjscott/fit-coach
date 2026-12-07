import {
  EFFORTS,
  isNamedActivityType,
  type Activity,
  type ActivityProposal,
  type FoodEntryAdd,
  type FoodProposal,
  type GuessedActivityField,
  type PortionChoice,
} from "@fit/shared";
import * as Crypto from "expo-crypto";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import {
  Actionsheet,
  ActionsheetBackdrop,
  ActionsheetContent,
  ActionsheetDragIndicator,
  ActionsheetDragIndicatorWrapper,
  ActionsheetScrollView,
} from "@/components/actionsheet";
import { Badge, BadgeText } from "@/components/badge";
import { Chip } from "@/components/chip";
import {
  FormControl,
  FormControlError,
  FormControlErrorText,
  FormControlLabel,
  FormControlLabelText,
} from "@/components/form-control";
import { Heading } from "@/components/heading";
import { Icon } from "@/components/icons";
import { Input, InputField } from "@/components/input";
import { LoadingButton } from "@/components/loading-button";
import { Pressable } from "@/components/pressable";
import { Slider, SliderFilledTrack, SliderThumb, SliderTrack } from "@/components/slider";
import { HStack } from "@/components/stack";
import { Text } from "@/components/text";
import { DateTimeField } from "@/features/workouts/components/date-time-field";
import { spacing } from "@/theme";
import {
  ACTIVITY_TYPE_LABELS,
  activityAnswers,
  EFFORT_LABELS,
  withEndTime,
  type ActivityDraft,
  type ActivityErrors,
} from "../../activities/activity-form";
import { activityProposalWhen, proposalsCount, proposedActivityDraft } from "../activity-proposal";
import { portionAt, proposalPortionLine, proposalSlider, proposalWhen } from "../proposal";

type ConfirmProposalsSheetProps = {
  isOpen: boolean;
  // The Coach's latest answer, kept while the sheet closes. A new answer has a new `answer` number, which starts over
  // with its own portions and Activities
  proposals: FoodProposal[];
  activities: ActivityProposal[];
  answer: number;
  today: string;
  onClose: () => void;
  // Logs one as a Food Entry, answering whether it worked
  onLog: (date: string, add: FoodEntryAdd) => Promise<boolean>;
  // Logs one as an Activity, answering whether it worked
  onLogActivity: (activity: Activity) => Promise<boolean>;
};

// A proposed Activity as the user edits it: its id, made once so a retried log is the same Activity; its answers as the
// Log activity sheet holds them; what the Coach guessed that the user hasn't changed; and what's wrong
type ActivityRow = { id: string; draft: ActivityDraft; guessed: GuessedActivityField[]; errors: ActivityErrors };

type ActivityChange = (
  changed: Partial<ActivityDraft>,
  fields: (keyof ActivityErrors)[],
  answered?: GuessedActivityField,
) => void;

// What the Coach understood, before anything is logged (spec #158 story 81, spec #246 stories 14 to 17): each food
// with where it goes and a portion slider, and each Activity with its minutes, Effort and end time to change and what
// was guessed flagged; any of them left out with ✕. Confirming checks the Activities first, then logs the foods one by
// one through the ordinary Food Entry route and the Activities as from Log activity; if one fails, those already logged
// leave the list and the rest stay to try again
export function ConfirmProposalsSheet({
  isOpen,
  proposals,
  activities,
  answer,
  today,
  onClose,
  onLog,
  onLogActivity,
}: ConfirmProposalsSheetProps) {
  return (
    <Actionsheet isOpen={isOpen} onClose={onClose}>
      <ActionsheetBackdrop />
      <ActionsheetContent>
        <ActionsheetDragIndicatorWrapper>
          <ActionsheetDragIndicator />
        </ActionsheetDragIndicatorWrapper>
        <ProposalList
          key={answer}
          proposals={proposals}
          activities={activities}
          today={today}
          onClose={onClose}
          onLog={onLog}
          onLogActivity={onLogActivity}
        />
      </ActionsheetContent>
    </Actionsheet>
  );
}

function ProposalList({
  proposals: proposedFoods,
  activities: proposedActivities,
  today,
  onClose,
  onLog,
  onLogActivity,
}: Omit<ConfirmProposalsSheetProps, "isOpen" | "answer">) {
  const [proposals, setProposals] = useState(proposedFoods);
  const [activities, setActivities] = useState<ActivityRow[]>(() =>
    proposedActivities.map((proposal) => ({
      id: Crypto.randomUUID(),
      draft: proposedActivityDraft(proposal, new Date()),
      guessed: proposal.guessed,
      errors: {},
    })),
  );
  const [logging, setLogging] = useState(false);

  const setPortion = (index: number, portion: PortionChoice) =>
    setProposals((list) => list.map((p, i) => (i === index ? { ...p, portion } : p)));
  const leaveOut = (index: number) => setProposals((list) => list.filter((_, i) => i !== index));

  // A change clears its fields' errors, and a guess the user answered is no longer a guess
  const changeActivity =
    (index: number): ActivityChange =>
    (changed, fields, answered) =>
      setActivities((list) =>
        list.map((row, i) =>
          i === index
            ? {
                ...row,
                draft: { ...row.draft, ...changed },
                guessed: row.guessed.filter((field) => field !== answered),
                errors: { ...row.errors, ...Object.fromEntries(fields.map((field) => [field, undefined])) },
              }
            : row,
        ),
      );
  const leaveOutActivity = (index: number) => setActivities((list) => list.filter((_, i) => i !== index));

  const confirm = async () => {
    // Every Activity is checked before anything is logged, so one that's wrong never leaves the rest half logged
    const now = new Date();
    const answers = activities.map((row) => activityAnswers(row.draft, { id: row.id, now }));
    if (answers.some((answer) => "errors" in answer)) {
      setActivities((list) =>
        list.map((row, i) => {
          const answer = answers[i]!;
          return "errors" in answer ? { ...row, errors: answer.errors } : row;
        }),
      );
      return;
    }
    setLogging(true);
    for (const [i, { date, meal, food, portion }] of proposals.entries()) {
      if (!(await onLog(date, { meal, food, portion }))) {
        setProposals(proposals.slice(i));
        setLogging(false);
        return;
      }
    }
    setProposals([]);
    for (const [i, answer] of answers.entries()) {
      if (!("activity" in answer) || !(await onLogActivity(answer.activity))) {
        setActivities(activities.slice(i));
        setLogging(false);
        return;
      }
    }
    onClose();
  };

  if (!proposals.length && !activities.length) {
    return (
      <View style={styles.body}>
        <Heading size="lg">Nothing found</Heading>
        <Text color="muted">
          Say what you ate or did, like “two eggs and a slice of toast for breakfast” or “ran 10k after work”.
        </Text>
        <LoadingButton label="OK" size="lg" fullWidth onPress={onClose} />
      </View>
    );
  }

  // The sections are headed only when there are both
  const both = proposals.length > 0 && activities.length > 0;

  return (
    <View style={styles.body}>
      <Heading size="lg">Is this right?</Heading>
      <ActionsheetScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {both ? <SectionLabel>Food</SectionLabel> : null}
        {proposals.map((proposal, index) => (
          <ProposalRow
            key={`${proposal.food.id}-${index}`}
            proposal={proposal}
            today={today}
            disabled={logging}
            onPortion={(portion) => setPortion(index, portion)}
            onLeaveOut={() => leaveOut(index)}
          />
        ))}
        {both ? <SectionLabel>Activities</SectionLabel> : null}
        {activities.map((row, index) => (
          <ActivityProposalRow
            key={row.id}
            row={row}
            today={today}
            disabled={logging}
            onChange={changeActivity(index)}
            onLeaveOut={() => leaveOutActivity(index)}
          />
        ))}
      </ActionsheetScrollView>
      <View style={styles.buttons}>
        <LoadingButton label="Cancel" size="lg" variant="outline" disabled={logging} onPress={onClose} />
        <LoadingButton
          label={`Log ${proposalsCount(proposals.length, activities.length)}`}
          size="lg"
          loading={logging}
          onPress={confirm}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Text size="sm" weight="semiBold" color="muted" accessibilityRole="header">
      {children}
    </Text>
  );
}

function ProposalRow({
  proposal: { date, meal, food, portion },
  today,
  disabled,
  onPortion,
  onLeaveOut,
}: {
  proposal: FoodProposal;
  today: string;
  disabled: boolean;
  onPortion: (portion: PortionChoice) => void;
  onLeaveOut: () => void;
}) {
  // The slider's range is set by what the Coach understood, so it doesn't move as the portion does
  const [slider] = useState(() => proposalSlider(portion));
  const line = proposalPortionLine(food, portion);

  return (
    <View style={styles.row}>
      <RowHeader
        title={food.name}
        when={proposalWhen({ date, meal }, today)}
        disabled={disabled}
        onLeaveOut={onLeaveOut}
      />
      <Slider
        value={"serving" in portion ? portion.count : portion.grams}
        minValue={slider.min}
        maxValue={slider.max}
        step={slider.step}
        isDisabled={disabled}
        onChange={(value) => onPortion(portionAt(portion, value))}
        accessibilityLabel={`Portion of ${food.name}`}
      >
        <SliderTrack>
          <SliderFilledTrack />
        </SliderTrack>
        <SliderThumb />
      </Slider>
      <Text size="sm" accessibilityLiveRegion="polite">
        {line}
      </Text>
    </View>
  );
}

// One proposed Activity (story 15): what it was, when it ended, and its minutes, Effort and end time to change, each
// guess flagged until the user changes it. A sport or other the words didn't name asks for its name
function ActivityProposalRow({
  row: { draft, guessed, errors },
  today,
  disabled,
  onChange,
  onLeaveOut,
}: {
  row: ActivityRow;
  today: string;
  disabled: boolean;
  onChange: ActivityChange;
  onLeaveOut: () => void;
}) {
  const typeLabel = ACTIVITY_TYPE_LABELS[draft.type];
  const title = draft.name.trim() || typeLabel;
  const error = (field: keyof ActivityErrors) =>
    errors[field] ? (
      <FormControlError>
        <FormControlErrorText>{errors[field]}</FormControlErrorText>
      </FormControlError>
    ) : null;
  const label = (text: string, field?: GuessedActivityField) => (
    <FormControlLabel>
      <HStack spacing={2}>
        <FormControlLabelText>{text}</FormControlLabelText>
        {field && guessed.includes(field) ? (
          <Badge action="info" size="sm">
            <BadgeText>Guessed</BadgeText>
          </Badge>
        ) : null}
      </HStack>
    </FormControlLabel>
  );

  return (
    <View style={styles.row}>
      <RowHeader title={title} when={activityProposalWhen(draft, today)} disabled={disabled} onLeaveOut={onLeaveOut} />
      {isNamedActivityType(draft.type) ? (
        <FormControl isInvalid={!!errors.name}>
          {label("Name")}
          <Input size="sm">
            <InputField
              value={draft.name}
              onChangeText={(name) => onChange({ name }, ["name"])}
              placeholder={draft.type === "sport" ? "Football" : "Yoga"}
              accessibilityLabel={`Name of the ${typeLabel.toLowerCase()}`}
              editable={!disabled}
            />
          </Input>
          {error("name")}
        </FormControl>
      ) : null}
      <FormControl isInvalid={!!errors.minutes}>
        {label("Minutes", "minutes")}
        <Input size="sm">
          <InputField
            value={draft.minutes}
            onChangeText={(minutes) => onChange({ minutes }, ["minutes"], "minutes")}
            keyboardType="number-pad"
            accessibilityLabel={`Minutes of ${title}`}
            editable={!disabled}
          />
        </Input>
        {error("minutes")}
      </FormControl>
      <FormControl isInvalid={!!errors.effort}>
        {label("How hard", "effort")}
        <HStack spacing={2} wrap="wrap" accessibilityRole="radiogroup" accessibilityLabel={`Effort of ${title}`}>
          {EFFORTS.map((effort) => (
            <Chip
              key={effort}
              label={EFFORT_LABELS[effort].label}
              selected={draft.effort === effort}
              disabled={disabled}
              onPress={() => onChange({ effort }, ["effort"], "effort")}
            />
          ))}
        </HStack>
        {draft.effort ? (
          <Text size="sm" color="muted">
            {EFFORT_LABELS[draft.effort].talkTest}
          </Text>
        ) : null}
        {error("effort")}
      </FormControl>
      <DateTimeField
        label="Ended at"
        timeOnly
        value={draft.endedAt}
        onChange={(time) => onChange(withEndTime(draft, time), ["endedAt"])}
        error={errors.endedAt}
      />
    </View>
  );
}

function RowHeader({
  title,
  when,
  disabled,
  onLeaveOut,
}: {
  title: string;
  when: string;
  disabled: boolean;
  onLeaveOut: () => void;
}) {
  return (
    <View style={styles.rowHeader}>
      <View style={{ flex: 1 }}>
        <Text weight="semiBold">{title}</Text>
        <Text size="sm" color="muted">
          {when}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Leave out ${title}`}
        hitSlop={8}
        disabled={disabled}
        onPress={onLeaveOut}
      >
        <Icon name="circleX" color="subtle" size={22} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing[4], paddingBottom: spacing[4] },
  list: { maxHeight: 460 },
  listContent: { gap: spacing[5] },
  row: { gap: spacing[2] },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: spacing[3] },
  buttons: { flexDirection: "row", gap: spacing[3] },
});
