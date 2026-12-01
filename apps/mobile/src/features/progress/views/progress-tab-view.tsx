import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Segmented } from "@/components/segmented";
import HistoryView from "@/features/workouts/views/history-view";
import { spacing, useTheme } from "@/theme";
import type { ProgressTabView as TabView } from "../stored-progress-view";
import { storedProgressView } from "../stored-progress";
import { ProgressView } from "./progress-view";

const VIEWS: { value: TabView; label: string }[] = [
  { value: "progress", label: "Progress" },
  { value: "history", label: "History" },
];

// The Progress tab (spec #214 stories 1 to 5): Progress | History at the top, as the Food tab's halves, opening on the
// view last chosen, Progress the first time. History is its own view unchanged, owning its scrolling and paging
export default function ProgressTabView() {
  const { colors } = useTheme();
  // Undefined while the phone's choice is read, so the wrong view never flashes up
  const [view, setView] = useState<TabView | undefined>(undefined);

  useEffect(() => {
    let live = true;
    storedProgressView.read().then(
      (stored) => live && setView((chosen) => chosen ?? stored),
      () => live && setView((chosen) => chosen ?? "progress"),
    );
    return () => {
      live = false;
    };
  }, []);

  const choose = (chosen: TabView) => {
    setView(chosen);
    storedProgressView.keep(chosen).catch(() => {});
  };

  return (
    <View style={[styles.tab, { backgroundColor: colors.bg }]}>
      {view ? (
        <>
          <View style={styles.switcher}>
            <Segmented options={VIEWS} value={view} onChange={choose} />
          </View>
          <View style={styles.tab}>{view === "progress" ? <ProgressView /> : <HistoryView />}</View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { flex: 1 },
  switcher: { paddingHorizontal: spacing[5], paddingTop: spacing[3] },
});
