import type { IconName } from "@/components/icons";

// The tab bar, in order. The Exercise library is the first row in Profile, not a tab, so Food fits without five
// tabs (#159). Progress keeps History's route, so old links to a Workout's detail at /history/[id] still work (#214)
export const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Today", icon: "home" },
  { name: "food", title: "Food", icon: "flame" },
  { name: "history", title: "Progress", icon: "chart" },
  { name: "profile", title: "Profile", icon: "user" },
];
