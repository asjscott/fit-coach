import { bodyWeightInUnit, waistUnitOf } from "@fit/shared";
import { useRef, useState } from "react";
import { Chip } from "@/components/chip";
import {
  FormControl,
  FormControlError,
  FormControlErrorText,
  FormControlHelper,
  FormControlHelperText,
  FormControlLabel,
  FormControlLabelText,
} from "@/components/form-control";
import { Heading } from "@/components/heading";
import { Input, InputField } from "@/components/input";
import { LoadingButton } from "@/components/loading-button";
import { Modal, ModalBackdrop, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@/components/modal";
import { HStack, Stack } from "@/components/stack";
import { Text } from "@/components/text";
import { useToast } from "@/contexts/toast-context";
import { useCurrentUser, useTimeZone, useWeightUnit } from "@/features/user/current-user-provider";
import { weighInAnswers, weighInDays, type WeighInText } from "../weigh-in";

// Logs a Weigh-in in the user's unit, for today unless they pick one of the 6 days before (spec #158 stories 14 to
// 17), with an optional Waist, in inches with lb and cm with kg, and Body Fat % (spec #226 stories 5 to 7). Rendered
// only while open, so each opening starts from today and the latest weight, the Waist and Body Fat blank. It can
// always be closed: closing while Save waits stops waiting, and Profile keeps the weight it had (#172)
export function LogWeighInModal({ onClose }: { onClose: () => void }) {
  const { user, logWeighIn } = useCurrentUser();
  const unit = useWeightUnit();
  const waistUnit = waistUnitOf(unit);
  const { showToast } = useToast();
  // The days as the server counts them, so every day offered is one it takes
  const timeZone = useTimeZone();
  const [days] = useState(() => weighInDays(new Date(), timeZone));
  const [date, setDate] = useState(days[0].date);
  const latestKg = user?.latestWeighIn?.kg;
  const [text, setText] = useState<WeighInText>({
    weight: latestKg ? String(bodyWeightInUnit(latestKg, unit)) : "",
    waist: "",
    bodyFat: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof WeighInText, string>>>({});
  const [saving, setSaving] = useState(false);
  const saveController = useRef<AbortController | null>(null);

  const close = () => {
    saveController.current?.abort();
    onClose();
  };

  const field = (name: keyof WeighInText) => ({
    value: text[name],
    onChangeText: (value: string) => {
      setText((before) => ({ ...before, [name]: value }));
      setErrors((before) => ({ ...before, [name]: undefined }));
    },
    keyboardType: "decimal-pad" as const,
  });

  const handleSave = async () => {
    const answers = weighInAnswers(text, unit);
    if ("errors" in answers) {
      setErrors(answers.errors);
      return;
    }
    const controller = new AbortController();
    saveController.current = controller;
    setSaving(true);
    try {
      await logWeighIn(date, answers.upload, controller.signal);
      onClose();
    } catch (err) {
      // Closed while saving: the user has moved on, so there's nothing to say
      if (controller.signal.aborted) return;
      showToast("Couldn't log your weight", { error: err });
    } finally {
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  const error = (name: keyof WeighInText) =>
    errors[name] ? (
      <FormControlError>
        <FormControlErrorText>{errors[name]}</FormControlErrorText>
      </FormControlError>
    ) : null;

  return (
    <Modal isOpen onClose={close}>
      <ModalBackdrop />
      <ModalContent>
        <ModalHeader>
          <Heading size="md">Log weight</Heading>
        </ModalHeader>
        <ModalBody>
          <Stack spacing={4}>
            <Text color="muted">
              Weigh yourself before breakfast. Your Daily Targets follow it, and another Weigh-in the same day replaces
              it.
            </Text>
            <FormControl isInvalid={!!errors.weight}>
              <Input>
                <InputField {...field("weight")} placeholder={unit} accessibilityLabel={`Weight in ${unit}`} />
              </Input>
              {error("weight")}
            </FormControl>
            <FormControl isInvalid={!!errors.waist}>
              <FormControlLabel>
                <FormControlLabelText>Waist (optional)</FormControlLabelText>
              </FormControlLabel>
              <Input>
                <InputField
                  {...field("waist")}
                  placeholder={waistUnit}
                  accessibilityLabel={`Waist in ${waistUnit}, optional`}
                />
              </Input>
              <FormControlHelper>
                <FormControlHelperText size="sm">At your navel, relaxed, tape level</FormControlHelperText>
              </FormControlHelper>
              {error("waist")}
            </FormControl>
            <FormControl isInvalid={!!errors.bodyFat}>
              <FormControlLabel>
                <FormControlLabelText>Body fat (optional)</FormControlLabelText>
              </FormControlLabel>
              <Input>
                <InputField {...field("bodyFat")} placeholder="%" accessibilityLabel="Body fat in percent, optional" />
              </Input>
              {error("bodyFat")}
            </FormControl>
            <Stack spacing={2}>
              <Text size="sm" color="muted">
                Weighed on
              </Text>
              <HStack spacing={2} wrap="wrap">
                {days.map((day) => (
                  <Chip
                    key={day.date}
                    label={day.label}
                    selected={day.date === date}
                    onPress={() => setDate(day.date)}
                  />
                ))}
              </HStack>
            </Stack>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <LoadingButton label="Cancel" size="sm" action="secondary" onPress={close} />
          <LoadingButton label="Save" size="sm" action="primary" loading={saving} onPress={handleSave} />
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
