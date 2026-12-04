/**
 * "Remove ads" state machine for Root + Settings (ADR-0009).
 *
 * - Launch: asks StoreKit's current entitlements (no sync, never prompts).
 *   Owned → `setOwned(true)`. It only ever upgrades: a missing entitlement
 *   on launch (offline, signed out, StoreKit hiccup) never turns ads back on
 *   for someone who paid. Restore is the explicit path.
 * - Price: fetched once Settings first opens, shown as StoreKit's localized
 *   string; `null` until then (the row shows "…").
 * - Buy / Restore: report through `notify` (Alert on native, window.alert on
 *   web) and flip `owned` immediately, which hides the banner.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { strings } from '../i18n';
import {
  checkRemoveAdsOwned,
  fetchRemoveAdsProduct,
  purchaseRemoveAds,
  restoreRemoveAds,
} from './iap';

export interface RemoveAds {
  owned: boolean;
  price: string | null;
  busy: boolean;
  onBuy: () => void;
  onRestore: () => void;
}

export function useRemoveAds({
  owned,
  setOwned,
  settingsOpen,
  notify,
}: {
  owned: boolean;
  setOwned: (owned: boolean) => void;
  settingsOpen: boolean;
  notify: (title: string, message: string) => void;
}): RemoveAds {
  const [price, setPrice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setOwnedRef = useRef(setOwned);
  setOwnedRef.current = setOwned;
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  useEffect(() => {
    void checkRemoveAdsOwned().then((o) => {
      if (live.current && o === true) setOwnedRef.current(true);
    });
  }, []);

  const asked = useRef(false);
  useEffect(() => {
    if (!settingsOpen || owned || asked.current) return;
    asked.current = true;
    void fetchRemoveAdsProduct().then((p) => {
      if (!live.current) return;
      if (p?.price) setPrice(p.price);
      else asked.current = false; // try again next time Settings opens
    });
  }, [settingsOpen, owned]);

  const onBuy = useCallback(() => {
    if (busy) return;
    setBusy(true);
    void purchaseRemoveAds().then((result) => {
      if (!live.current) return;
      setBusy(false);
      if (result === 'owned') {
        setOwnedRef.current(true);
        notify(strings.ads.purchasedTitle, strings.ads.purchasedMessage);
      } else if (result === 'unavailable') {
        notify(strings.ads.unavailableTitle, strings.ads.unavailableMessage);
      }
      // 'cancelled': the user backed out of the payment sheet; say nothing.
    });
  }, [busy, notify]);

  const onRestore = useCallback(() => {
    if (busy) return;
    setBusy(true);
    void restoreRemoveAds().then((o) => {
      if (!live.current) return;
      setBusy(false);
      if (o === true) {
        setOwnedRef.current(true);
        notify(strings.ads.restoredTitle, strings.ads.restoredMessage);
      } else if (o === false) {
        notify(strings.ads.notFoundTitle, strings.ads.notFoundMessage);
      } else {
        notify(strings.ads.unavailableTitle, strings.ads.unavailableMessage);
      }
    });
  }, [busy, notify]);

  return { owned, price, busy, onBuy, onRestore };
}
