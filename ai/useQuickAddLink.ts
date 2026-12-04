/**
 * Quick add (PRD suito-1.2 W-C / G-D): the "＋ Expense" Control Center /
 * Lock Screen control and the Lock Screen mark open the app to the Entry sheet
 * in create mode.
 *
 * Two signals, either is enough:
 * - the `suito://new` link, at cold start (`Linking.getInitialURL`, handled
 *   once per process) or while running (`url` event);
 * - the control's App Group request (`widgetBridge.consumeQuickAdd`), checked
 *   on mount and on every return to the foreground. This covers a cold start
 *   where the intent opens the URL before JS is listening.
 * Triggers within `QUICK_ADD_DEDUPE_MS` of each other open the sheet once.
 *
 * `onQuickAdd` is read through a ref, so callers may pass an inline function.
 * Mount once, where the Entry sheet's opener lives, with `enabled` = the store
 * is hydrated.
 */
import { useEffect, useRef } from 'react';
import { AppState as RNAppState, Linking } from 'react-native';

import { widgetBridge, type WidgetBridge } from '../modules/suito-ai';

export const QUICK_ADD_URL = 'suito://new';
export const QUICK_ADD_DEDUPE_MS = 1500;

/** True for `suito://new`, `suito:///new`, `suito://new/` and `suito://new?source=control`. */
export function isQuickAddUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const match = /^suito:\/\/\/?([^?#]*)/i.exec(url.trim());
  return !!match && match[1].replace(/\/+$/, '').toLowerCase() === 'new';
}

let initialHandled = false;

/** Test hook: forget that the cold-start URL was handled. */
export function resetQuickAddLinkForTests(): void {
  initialHandled = false;
}

export function useQuickAddLink(
  onQuickAdd: () => void,
  enabled = true,
  bridge: Pick<WidgetBridge, 'consumeQuickAdd'> = widgetBridge,
): void {
  const latest = useRef(onQuickAdd);
  latest.current = onQuickAdd;
  const lastOpen = useRef(-Infinity);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const open = () => {
      if (!alive) return;
      const now = Date.now();
      if (now - lastOpen.current < QUICK_ADD_DEDUPE_MS) return;
      lastOpen.current = now;
      latest.current();
    };
    const checkRequest = () => {
      void bridge.consumeQuickAdd().then((requested) => {
        if (requested) open();
      });
    };

    if (!initialHandled) {
      initialHandled = true;
      Linking.getInitialURL()
        .then((url) => {
          if (isQuickAddUrl(url)) open();
        })
        .catch(() => {});
    }
    checkRequest();

    const urlSub = Linking.addEventListener('url', ({ url }) => {
      if (!isQuickAddUrl(url)) return;
      open();
      // The control set a request too; drop it so a later foreground doesn't reopen.
      void bridge.consumeQuickAdd();
    });
    const appSub = RNAppState.addEventListener('change', (status) => {
      if (status === 'active') checkRequest();
    });
    return () => {
      alive = false;
      urlSub.remove();
      appSub.remove();
    };
  }, [enabled, bridge]);
}
