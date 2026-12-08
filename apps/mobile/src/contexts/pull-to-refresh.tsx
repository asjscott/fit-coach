import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

// A screen's reload: returns a promise while it's loading, or nothing
type Reload = () => unknown;

type PullToRefresh = {
  reloads: Set<Reload>;
  refreshing: boolean;
  refresh: () => Promise<void>;
};

const PullToRefreshContext = createContext<PullToRefresh | null>(null);

// Runs every reload at once and waits for them all. A failed one shows its own error, as it does on a visit
export async function refreshAll(reloads: Iterable<Reload>): Promise<void> {
  await Promise.allSettled([...reloads].map(async (reload) => reload()));
}

// Pull-to-refresh for a screen (RA1): every reload useReloadOnVisit runs inside it also runs when the screen is pulled
// down. Wrap the screen's route in it, so the screen's own hooks are inside
export function PullToRefreshProvider({ children }: { children: ReactNode }) {
  const [reloads] = useState(() => new Set<Reload>());
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshAll(reloads);
    } finally {
      setRefreshing(false);
    }
  }, [reloads]);
  const value = useMemo(() => ({ reloads, refreshing, refresh }), [reloads, refreshing, refresh]);
  return <PullToRefreshContext value={value}>{children}</PullToRefreshContext>;
}

// The screen's pull-to-refresh, or null outside a PullToRefreshProvider
export const usePullToRefresh = () => use(PullToRefreshContext);

// Adds a reload to the screen's pull-to-refresh while the component is mounted; nothing outside one
export function useReloadOnPull(reload: Reload) {
  const reloads = use(PullToRefreshContext)?.reloads;
  useEffect(() => {
    if (!reloads) return;
    reloads.add(reload);
    return () => {
      reloads.delete(reload);
    };
  }, [reloads, reload]);
}
