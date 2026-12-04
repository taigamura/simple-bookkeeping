import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate()
  );
}

/** Keep the app's notion of today current across midnight and foregrounding. */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => {
      const now = new Date();
      setToday((current) => (sameLocalDay(current, now) ? current : now));
    };
    const interval = setInterval(refresh, 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  return today;
}

/** How long the app must sit in the background before it returns to today (T-C). */
export const RETURN_TO_TODAY_AFTER_MS = 5 * 60_000;

/**
 * Call `onReturn` when the app comes back to the foreground after at least
 * `thresholdMs` in the background (PRD suito-1.2 T-C). The background clock
 * starts at the first non-active state (iOS goes `inactive` → `background`;
 * web's visibility change reports `background`), so a brief Control Center
 * pull-down that never backgrounds still counts from when it began. Under the
 * threshold nothing happens: the user keeps their place.
 *
 * `thresholdMs` is injectable for tests; `now` too (defaults to `Date.now`,
 * which Playwright's clock and jest's fake timers both control).
 */
export function useForegroundAfter(
  onReturn: () => void,
  thresholdMs: number = RETURN_TO_TODAY_AFTER_MS,
  now: () => number = Date.now,
): void {
  const callback = useRef(onReturn);
  callback.current = onReturn;

  useEffect(() => {
    let leftAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        if (leftAt === null) leftAt = now();
        return;
      }
      if (leftAt === null) return; // active → active: never actually left
      const away = now() - leftAt;
      leftAt = null;
      if (away >= thresholdMs) callback.current();
    });
    return () => subscription.remove();
  }, [thresholdMs, now]);
}
