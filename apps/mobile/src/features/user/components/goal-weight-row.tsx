import { bodyWeightInUnit } from "@fit/shared";
import { useState } from "react";
import { FormControl, FormControlError, FormControlErrorText } from "@/components/form-control";
import { Heading } from "@/components/heading";
import { Input, InputField } from "@/components/input";
import { LoadingButton } from "@/components/loading-button";
import { Modal, ModalBackdrop, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@/components/modal";
import { Stack } from "@/components/stack";
import { Text } from "@/components/text";
import { useToast } from "@/contexts/toast-context";
import { EditRow } from "@/features/nutrition/components/nutrition-rows";
import { useCurrentUser, useWeightUnit } from "@/features/user/current-user-provider";
import { goalWeightAnswer, goalWeightValue } from "../goal-weight";

// The optional Goal Weight, for lose_fat and build_muscle only (spec #226 stories 56 and 57): where the user is heading,
// in their unit. The caller leaves it out for recomp and athletic
export function GoalWeightRow() {
  const { user } = useCurrentUser();
  const unit = useWeightUnit();
  const goalWeightKg = user?.profile.goalWeightKg;

  return (
    <EditRow label="Goal Weight" value={goalWeightValue(goalWeightKg, unit)}>
      {(close) => <GoalWeightModal current={goalWeightKg} onClose={close} />}
    </EditRow>
  );
}

function GoalWeightModal({ current, onClose }: { current: number | undefined; onClose: () => void }) {
  const { updateUser } = useCurrentUser();
  const unit = useWeightUnit();
  const { showToast } = useToast();
  const [text, setText] = useState(current === undefined ? "" : String(bodyWeightInUnit(current, unit)));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<"save" | "clear" | null>(null);

  const save = async (goalWeightKg: number | null, which: "save" | "clear") => {
    setSaving(which);
    try {
      await updateUser({ profile: { goalWeightKg } });
      onClose();
    } catch (err) {
      showToast("Couldn't change the Goal Weight", { error: err });
    } finally {
      setSaving(null);
    }
  };

  const handleSave = () => {
    const answer = goalWeightAnswer(text, unit, current);
    if ("error" in answer) {
      setError(answer.error);
      return;
    }
    void save(answer.kg, "save");
  };

  return (
    <Modal isOpen onClose={() => saving === null && onClose()}>
      <ModalBackdrop />
      <ModalContent>
        <ModalHeader>
          <Heading size="md">Goal Weight</Heading>
        </ModalHeader>
        <ModalBody>
          <Stack spacing={3}>
            <Text color="muted">
              Where you&apos;re heading. Progress says roughly how far away it is, and the Coach asks when you get
              there.
            </Text>
            <FormControl isInvalid={!!error}>
              <Input>
                <InputField
                  value={text}
                  onChangeText={(value) => {
                    setText(value);
                    setError(null);
                  }}
                  keyboardType="decimal-pad"
                  placeholder={unit}
                  accessibilityLabel={`Goal Weight in ${unit}`}
                />
              </Input>
              {error ? (
                <FormControlError>
                  <FormControlErrorText>{error}</FormControlErrorText>
                </FormControlError>
              ) : null}
            </FormControl>
          </Stack>
        </ModalBody>
        <ModalFooter>
          {current !== undefined ? (
            <LoadingButton
              label="Clear"
              size="sm"
              action="secondary"
              loading={saving === "clear"}
              disabled={saving !== null}
              onPress={() => save(null, "clear")}
            />
          ) : null}
          <LoadingButton
            label="Save"
            size="sm"
            action="primary"
            loading={saving === "save"}
            disabled={saving !== null}
            onPress={handleSave}
          />
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
