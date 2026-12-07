import { loggableDates } from "@fit/engines";
import type { ActivityProposal, FoodProposal } from "@fit/shared";
import { useRef, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Input, InputClear, InputField } from "@/components/input";
import { LoadingButton } from "@/components/loading-button";
import { Text } from "@/components/text";
import { useToast } from "@/contexts/toast-context";
import { useFoodEntries } from "@/features/food/hooks/use-food-entries";
import { useTimeZone } from "@/features/user/current-user-provider";
import { useLogbook } from "@/features/workouts/logbook-provider";
import { spacing } from "@/theme";
import { proposalsCount } from "../activity-proposal";
import { useTellTheCoach } from "../hooks/use-tell-the-coach";
import { ConfirmProposalsSheet } from "./confirm-proposals-sheet";

// "Tell the coach" on Today (spec #158 stories 79 to 83, spec #246 stories 13 to 18): what the user ate and did, in
// words, becomes proposed Food Entries and Activities behind one confirm sheet. Hidden when the API has no parser (no
// Gemini key) or can't be reached; Log activity works without it. `onLogged` reloads the day once something is logged
export function TellTheCoachBox({ onLogged, style }: { onLogged: () => void; style?: StyleProp<ViewStyle> }) {
  const { available, parse } = useTellTheCoach();
  const timeZone = useTimeZone();
  const { showToast } = useToast();
  const { add } = useFoodEntries(onLogged);
  const { logActivity } = useLogbook();
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false);
  const [sheet, setSheet] = useState<{
    isOpen: boolean;
    proposals: FoodProposal[];
    activities: ActivityProposal[];
    answer: number;
    today: string;
  }>({ isOpen: false, proposals: [], activities: [], answer: 0, today: "" });
  // How many foods and Activities this answer has logged so far: a ref, as the sheet closes straight after the last
  // one logs
  const logged = useRef({ foods: 0, activities: 0 });

  if (!available) return null;

  const ask = async () => {
    const words = text.trim();
    if (!words) return;
    setAsking(true);
    const today = loggableDates(new Date(), timeZone)[0];
    const answer = await parse(words, today);
    setAsking(false);
    if (answer) {
      logged.current = { foods: 0, activities: 0 };
      setSheet((s) => ({ isOpen: true, ...answer, answer: s.answer + 1, today }));
    }
  };

  const close = () => {
    setSheet((s) => ({ ...s, isOpen: false }));
    const { foods, activities } = logged.current;
    if (foods || activities) {
      // The words are done with once something from them is logged
      setText("");
      showToast(`Logged ${proposalsCount(foods, activities)}`, { type: "success" });
      logged.current = { foods: 0, activities: 0 };
    }
  };

  return (
    <View style={[styles.box, style]}>
      <Text size="sm" weight="semiBold" color="muted">
        Tell the coach
      </Text>
      <View style={styles.row}>
        <Input size="md" style={{ flex: 1 }}>
          <InputField
            value={text}
            onChangeText={setText}
            placeholder="Eggs and toast, ran 10k after work"
            accessibilityLabel="Tell the coach what you ate or did"
            returnKeyType="send"
            onSubmitEditing={ask}
            maxLength={500}
          />
          {text ? <InputClear onPress={() => setText("")} accessibilityLabel="Clear what you told the coach" /> : null}
        </Input>
        <LoadingButton label="Tell" size="md" loading={asking} disabled={!text.trim()} onPress={ask} />
      </View>
      <ConfirmProposalsSheet
        isOpen={sheet.isOpen}
        proposals={sheet.proposals}
        activities={sheet.activities}
        answer={sheet.answer}
        today={sheet.today}
        onClose={close}
        onLog={async (date, entry) => {
          const ok = await add(date, entry);
          if (ok) logged.current.foods += 1;
          return ok;
        }}
        onLogActivity={async (activity) => {
          // Pending on the phone until it uploads, as from Log activity, so this works offline
          try {
            await logActivity(activity);
            logged.current.activities += 1;
            return true;
          } catch (err) {
            showToast("Couldn't log the Activity", { error: err });
            return false;
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing[2] },
  row: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
});
