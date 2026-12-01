import { useCallback, useEffect, useState } from "react";

// A choice kept on the phone, such as the Progress tab's view or the strength graph's Exercise
export type StoredChoice<T> = { read: () => Promise<T | null>; keep: (choice: T) => Promise<unknown> };

// The choice kept on the phone, and choosing another, which is kept too. Undefined while the phone's copy is read, so
// nothing shows or loads for the wrong one first; `fallback` when there's none or it can't be read. A choice made meanwhile wins
export function useStoredChoice<T>(stored: StoredChoice<T>, fallback: T | null) {
  const [chosen, setChosen] = useState<T | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    const settle = (value: T | null) => live && setChosen((now) => (now === undefined ? value : now));
    stored.read().then(
      (value) => settle(value ?? fallback),
      () => settle(fallback),
    );
    return () => {
      live = false;
    };
  }, [stored, fallback]);

  const choose = useCallback(
    (choice: T) => {
      setChosen(choice);
      stored.keep(choice).catch(() => {});
    },
    [stored],
  );

  return [chosen, choose] as const;
}
