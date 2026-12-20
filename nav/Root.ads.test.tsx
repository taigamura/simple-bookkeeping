/**
 * Root wiring for the banner ad + Remove ads (ADR-0009): the quiet-launch gate
 * (no banner until AD_START_DELAY_MS idle with no sheet up, so the first
 * launch's switch sheet is clean), hidden under sheets, gone once owned, and
 * the launch re-validation from StoreKit. Geometry is pinned by e2e/ads.spec.ts.
 */
jest.mock('@gorhom/bottom-sheet', () => require('../test-utils/gorhomBottomSheetWebMock'));
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../platform/haptics', () => ({
  entrySaved: jest.fn(),
  keypadTap: jest.fn(),
  milestoneReached: jest.fn(),
}));
jest.mock('../platform/shareFile', () => ({ shareTextFile: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {} }));
// Jest has no AdMob module; stand in a present one and a plain banner box.
jest.mock('../platform/ads', () => ({ adsAvailable: () => true, initAds: jest.fn(async () => {}) }));
/** Each mounted slot reports here; tests resolve it as a fill or a no-fill. */
const slots: { onFailed: () => void; onLoaded?: () => void }[] = [];
jest.mock('./BannerAdSlot', () => {
  const { View } = require('react-native');
  return {
    BannerAdSlot: (props: { onFailed: () => void; onLoaded?: () => void }) => {
      slots.push(props);
      return <View testID="ad-banner" />;
    },
  };
});
jest.mock('../platform/iap', () => ({
  checkRemoveAdsOwned: jest.fn(async () => false),
  fetchRemoveAdsProduct: jest.fn(async () => ({ price: '¥300' })),
  purchaseRemoveAds: jest.fn(async () => 'owned'),
  restoreRemoveAds: jest.fn(async () => false),
}));

import React, { useState } from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '../i18n';
import { AD_START_DELAY_MS } from '../platform/adConfig';
import { initAds } from '../platform/ads';
import { checkRemoveAdsOwned } from '../platform/iap';
import { DEFAULT_STATE, type AppState as State } from '../store/schema';
import { ThemeProvider } from '../theme';
import { Root } from './Root';

const QUIET: State = { ...DEFAULT_STATE, moments: { ...DEFAULT_STATE.moments, switchSheetSeen: true } };

function Harness({ initial, onUpdate }: { initial: State; onUpdate?: (s: State) => void }) {
  const [state, setState] = useState(initial);
  return (
    <ThemeProvider>
      <Root
        state={state}
        update={(patch) =>
          setState((prev) => {
            const next = { ...prev, ...patch };
            onUpdate?.(next);
            return next;
          })
        }
        showCorruptNotice={false}
        hasCorruptStash={false}
        readCorruptStash={async () => null}
      />
    </ThemeProvider>
  );
}

const visible = () => {
  const dock = screen.queryByTestId('ad-dock');
  if (!dock) return false;
  const style = [dock.props.style].flat(Infinity) as { display?: string }[];
  return !style.some((s) => s?.display === 'none');
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

it('arms after the quiet delay, then initializes the SDK', async () => {
  render(<Harness initial={QUIET} />);
  expect(screen.queryByTestId('ad-banner')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS + 10);
  });
  expect(screen.getByTestId('ad-banner')).toBeTruthy();
  expect(visible()).toBe(true);
  expect(initAds).toHaveBeenCalledTimes(1);
});

it('waits out the first-launch switch sheet', async () => {
  render(<Harness initial={DEFAULT_STATE} />);
  expect(screen.getByText(strings.moments.switchTitle)).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS * 3);
  });
  expect(screen.queryByTestId('ad-banner')).toBeNull();
  expect(initAds).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(screen.getByLabelText(strings.moments.startFresh));
  });
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS + 10);
  });
  expect(screen.getByTestId('ad-banner')).toBeTruthy();
});

it('is hidden while a sheet is open', async () => {
  render(<Harness initial={QUIET} />);
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS + 10);
  });
  await act(async () => {
    fireEvent.press(screen.getAllByLabelText(strings.nav.settings)[0]);
  });
  expect(visible()).toBe(false);
});

it('never shows once Remove ads is owned', async () => {
  render(<Harness initial={{ ...QUIET, adsRemoved: true }} />);
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS * 3);
  });
  expect(screen.queryByTestId('ad-banner')).toBeNull();
  expect(initAds).not.toHaveBeenCalled();
});

it('buying in Settings removes it at once and persists', async () => {
  let saved: State | null = null;
  render(<Harness initial={QUIET} onUpdate={(s) => (saved = s)} />);
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS + 10);
  });
  await act(async () => {
    fireEvent.press(screen.getAllByLabelText(strings.nav.settings)[0]);
  });
  await act(async () => {
    fireEvent.press(screen.getByTestId('settings-remove-ads'));
  });
  expect(saved!.adsRemoved).toBe(true);
  expect(screen.queryByTestId('ad-banner')).toBeNull();
  expect(Alert.alert).toHaveBeenCalledWith(strings.ads.purchasedTitle, strings.ads.purchasedMessage);
});

it('launch re-validation upgrades only', async () => {
  (checkRemoveAdsOwned as jest.Mock).mockResolvedValueOnce(true);
  let saved: State | null = null;
  const { unmount } = render(<Harness initial={QUIET} onUpdate={(s) => (saved = s)} />);
  await act(async () => {});
  expect(saved!.adsRemoved).toBe(true);
  unmount();

  // A missing entitlement on launch never turns ads back on for an owner.
  (checkRemoveAdsOwned as jest.Mock).mockResolvedValueOnce(false);
  const updates: State[] = [];
  render(<Harness initial={{ ...QUIET, adsRemoved: true }} onUpdate={(s) => updates.push(s)} />);
  await act(async () => {});
  expect(checkRemoveAdsOwned).toHaveBeenCalledTimes(2);
  expect(updates.every((s) => s.adsRemoved)).toBe(true);
});

it('no fill: a house card holds the band, and the banner is retried until it fills', async () => {
  slots.length = 0;
  render(<Harness initial={QUIET} />);
  await act(async () => {
    jest.advanceTimersByTime(AD_START_DELAY_MS + 10);
  });
  const first = slots.length;
  await act(async () => {
    slots[slots.length - 1].onFailed();
  });
  expect(screen.getByTestId('ad-house')).toBeTruthy();
  expect(visible()).toBe(true); // the band is kept, not collapsed

  // 30s later a fresh slot is mounted (a new ad request).
  const mountedBefore = slots.length;
  await act(async () => {
    jest.advanceTimersByTime(30_000 + 10);
  });
  expect(slots.length).toBeGreaterThan(mountedBefore);
  expect(slots.length).toBeGreaterThan(first);
  await act(async () => {
    slots[slots.length - 1].onLoaded?.();
  });
  expect(screen.queryByTestId('ad-house')).toBeNull();
  expect(screen.getByTestId('ad-banner')).toBeTruthy();
});
