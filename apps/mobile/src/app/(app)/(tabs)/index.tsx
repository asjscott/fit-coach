import { PullToRefreshProvider } from "@/contexts/pull-to-refresh";
import TodayView from "@/features/today/views/today-view";

// Today pulls to refresh (RA1): everything it reloads on a visit reloads on a pull too
export default function TodayRoute() {
  return (
    <PullToRefreshProvider>
      <TodayView />
    </PullToRefreshProvider>
  );
}
