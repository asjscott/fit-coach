import { LogbookError } from "@fit/engines";
import { ACTIVITY_TYPES, EFFORTS, isNamedActivityType, type Activity } from "@fit/shared";
import * as Crypto from "expo-crypto";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { View, type LayoutChangeEvent, type ScrollView } from "react-native";
import { Card } from "@/components/card";
import { Chip } from "@/components/chip";
import {
  FormControl,
  FormControlError,
  FormControlErrorText,
  FormControlLabel,
  FormControlLabelText,
} from "@/components/form-control";
import { Heading } from "@/components/heading";
import { Input, InputField } from "@/components/input";
import { LoadingButton } from "@/components/loading-button";
import { Modal, ModalBackdrop, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@/components/modal";
import { Pressable } from "@/components/pressable";
import { HStack, Stack } from "@/components/stack";
import { Text } from "@/components/text";
import { useToast } from "@/contexts/toast-context";
import { useCurrentUser, useTimeZone } from "@/features/user/current-user-provider";
import { DateTimeField } from "@/features/workouts/components/date-time-field";
import { useHistory } from "@/features/workouts/history-provider";
import { useLogbook } from "@/features/workouts/logbook-provider";
import {
  ACTIVITY_TYPE_LABELS,
  activityAnswers,
  activityKcalLine,
  activityDays,
  draftOf,
  EFFORT_LABELS,
  newActivityDraft,
  withDay,
  withEndTime,
  type ActivityDraft,
  type ActivityErrors,
} from "../activity-form";

// What the sheet edits: an Activity from History, Pending or uploaded, or nothing for a new one
export type EditedActivity = Activity & { isPending: boolean };

// Today's "Log activity" (spec #246 stories 1 to 8), and History's sheet to edit or delete one (stories 10 and 11).
// A new Activity, or an edit of a Pending one, is kept on the phone as Pending and uploads when it can, so this works
// offline; an uploaded one is edited or deleted on the server, which needs a connection. Rendered only while open, so
// each opening starts afresh
export function ActivityModal({ editing, onClose }: { editing?: EditedActivity; onClose: () => void }) {
  const { logActivity, deletePendingActivity, refreshPlannedWorkout } = useLogbook();
  const { changeActivity, deleteActivity } = useHistory();
  const { showToast } = useToast();
  const timeZone = useTimeZone();
  const weightKg = useCurrentUser().user?.profile.weightKg;
  const [days] = useState(() => {
    const loggable = activityDays(new Date(), timeZone);
    // An Activity being edited keeps its day on offer, even once it's no longer loggable, so the sheet shows it
    return editing && !loggable.some(({ date }) => date === editing.date)
      ? [...loggable, { date: editing.date, label: editing.date }]
      : loggable;
  });
  const [draft, setDraft] = useState<ActivityDraft>(() =>
    editing ? draftOf(editing) : newActivityDraft(new Date(), timeZone),
  );
  const [errors, setErrors] = useState<ActivityErrors>({});
  const [saving, setSaving] = useState<"save" | "delete" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const body = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where each field sits in the sheet, so a refused Save can scroll to the first wrong one (AC2)
  const fieldTops = useRef<Partial<Record<keyof ActivityErrors, number>>>({});
  const measured = (field: keyof ActivityErrors) => (event: LayoutChangeEvent) => {
    fieldTops.current[field] = event.nativeEvent.layout.y;
  };

  // The end time is below the fold on a small phone: the scroll bar shows there's more (AC1)
  useEffect(() => {
    const flash = setTimeout(() => body.current?.flashScrollIndicators(), 400);
    return () => clearTimeout(flash);
  }, []);

  const showErrors = (found: ActivityErrors) => {
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    const top = first && fieldTops.current[first];
    if (top !== undefined) body.current?.scrollTo({ y: top, animated: true });
  };

  const change = (changed: Partial<ActivityDraft>, fields: (keyof ActivityErrors)[]) => {
    setDraft((before) => ({ ...before, ...changed }));
    setErrors((before) => ({ ...before, ...Object.fromEntries(fields.map((field) => [field, undefined])) }));
  };

  const handleSave = async () => {
    const now = new Date();
    const answers = activityAnswers(draft, { id: editing?.id ?? Crypto.randomUUID(), now });
    if ("errors" in answers) {
      showErrors(answers.errors);
      return;
    }
    setSaving("save");
    try {
      if (editing && !editing.isPending) {
        const { type, name, minutes, effort, date, endedAt } = answers.activity;
        await changeActivity(editing.id, { type, name, minutes, effort, date, endedAt });
        refreshPlannedWorkout();
      } else {
        await logActivity(answers.activity);
      }
      onClose();
    } catch (err) {
      if (err instanceof LogbookError && err.field) {
        showErrors({ [err.field]: err.message });
      } else {
        showToast(editing ? "Couldn't change the Activity" : "Couldn't log the Activity", { error: err });
      }
      setSaving(null);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving("delete");
    try {
      if (editing.isPending) {
        await deletePendingActivity(editing.id);
      } else {
        await deleteActivity(editing.id);
        refreshPlannedWorkout();
      }
      onClose();
    } catch (err) {
      showToast("Couldn't delete the Activity", { error: err });
      setSaving(null);
    }
  };

  const error = (field: keyof ActivityErrors) =>
    errors[field] ? (
      <FormControlError>
        <FormControlErrorText>{errors[field]}</FormControlErrorText>
      </FormControlError>
    ) : null;

  return (
    <Modal isOpen onClose={onClose}>
      <ModalBackdrop />
      <ModalContent>
        <ModalHeader>
          <Heading size="md">{editing ? "Activity" : "Log activity"}</Heading>
        </ModalHeader>
        <ModalBody ref={body} showsVerticalScrollIndicator>
          <Stack spacing={4}>
            <HStack spacing={2} wrap="wrap" accessibilityRole="radiogroup" accessibilityLabel="Type">
              {ACTIVITY_TYPES.map((type) => (
                <Chip
                  key={type}
                  label={ACTIVITY_TYPE_LABELS[type]}
                  selected={draft.type === type}
                  onPress={() => change({ type }, ["name"])}
                />
              ))}
            </HStack>
            {isNamedActivityType(draft.type) ? (
              <View onLayout={measured("name")}>
                <FormControl isInvalid={!!errors.name}>
                  <FormControlLabel>
                    <FormControlLabelText>Name</FormControlLabelText>
                  </FormControlLabel>
                  <Input>
                    <InputField
                      value={draft.name}
                      onChangeText={(name) => change({ name }, ["name"])}
                      placeholder={draft.type === "sport" ? "Football" : "Yoga"}
                      accessibilityLabel="Name"
                    />
                  </Input>
                  {error("name")}
                </FormControl>
              </View>
            ) : null}
            <View onLayout={measured("minutes")}>
              <FormControl isInvalid={!!errors.minutes}>
                <FormControlLabel>
                  <FormControlLabelText>Minutes</FormControlLabelText>
                </FormControlLabel>
                <Input>
                  <InputField
                    value={draft.minutes}
                    onChangeText={(minutes) => change({ minutes }, ["minutes"])}
                    keyboardType="number-pad"
                    placeholder="min"
                    accessibilityLabel="Minutes"
                  />
                </Input>
                {error("minutes")}
              </FormControl>
            </View>
            <View onLayout={measured("effort")}>
              <FormControl isInvalid={!!errors.effort}>
                <FormControlLabel>
                  <FormControlLabelText>How hard was it?</FormControlLabelText>
                </FormControlLabel>
                <Stack spacing={2} accessibilityRole="radiogroup" accessibilityLabel="Effort">
                  {EFFORTS.map((effort) => {
                    const selected = draft.effort === effort;
                    return (
                      <Pressable
                        key={effort}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        onPress={() => change({ effort }, ["effort"])}
                      >
                        <Card size="sm" selected={selected}>
                          <HStack spacing={2}>
                            <Text weight="semiBold">{EFFORT_LABELS[effort].label}</Text>
                            <Text size="sm" color="muted">
                              {EFFORT_LABELS[effort].talkTest}
                            </Text>
                          </HStack>
                        </Card>
                      </Pressable>
                    );
                  })}
                </Stack>
                {error("effort")}
              </FormControl>
            </View>
            <EstimatedKcal line={activityKcalLine(draft, weightKg)} />
            <FormControl>
              <FormControlLabel>
                <FormControlLabelText>Day</FormControlLabelText>
              </FormControlLabel>
              <HStack spacing={2} wrap="wrap">
                {days.map((day) => (
                  <Chip
                    key={day.date}
                    label={day.label}
                    selected={day.date === draft.date}
                    onPress={() => change(withDay(draft, day.date, new Date()), ["endedAt"])}
                  />
                ))}
              </HStack>
            </FormControl>
            <View onLayout={measured("endedAt")}>
              <DateTimeField
                label="Ended at"
                timeOnly
                value={draft.endedAt}
                onChange={(time) => change(withEndTime(draft, time), ["endedAt"])}
                error={errors.endedAt}
              />
            </View>
          </Stack>
        </ModalBody>
        {confirmingDelete ? (
          // Asked in the sheet, as deleting a Workout asks first, without a second modal over this one
          <ModalFooter>
            <Text size="sm" style={{ flex: 1 }}>
              Delete this Activity? This can't be undone.
            </Text>
            <LoadingButton label="Keep" size="sm" action="secondary" onPress={() => setConfirmingDelete(false)} />
            <LoadingButton
              label="Delete"
              size="sm"
              action="negative"
              loading={saving === "delete"}
              disabled={saving !== null}
              onPress={handleDelete}
            />
          </ModalFooter>
        ) : (
          <ModalFooter>
            {editing ? (
              <LoadingButton
                label="Delete"
                size="sm"
                action="negative"
                disabled={saving !== null}
                onPress={() => setConfirmingDelete(true)}
              />
            ) : null}
            <LoadingButton label="Cancel" size="sm" action="secondary" onPress={onClose} />
            <LoadingButton
              label="Save"
              size="sm"
              action="primary"
              loading={saving === "save"}
              disabled={saving !== null}
              onPress={handleSave}
            />
          </ModalFooter>
        )}
      </ModalContent>
    </Modal>
  );
}

// The fields in the order the sheet shows them
const FIELD_ORDER: (keyof ActivityErrors)[] = ["name", "minutes", "effort", "endedAt"];

// Spec #246 story 33: what the Activity burned, net of resting, once its minutes and Effort are given
function EstimatedKcal({ line }: { line: string | null }) {
  if (!line) return null;
  return (
    <Text size="sm" color="muted" accessibilityLiveRegion="polite">
      About {line}
    </Text>
  );
}
