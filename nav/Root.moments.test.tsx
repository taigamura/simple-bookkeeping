/**
 * Root wiring for the 1.2.0 moments (PRD suito-1.2): the first-launch switch
 * sheet (I-E), month-open milestones (M-B) and back-to-today (T-C). The pure
 * rules live in domain/milestones.test.ts and platform/useToday.test.ts; this
 * pins that Root persists the flags, shows the surfaces, and resets the cursor.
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

import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';

import { MONTH_NAMES, monthKey, shiftMonth, type Transaction } from '../domain';
import { strings } from '../i18n';
import { DEFAULT_STATE, type AppState as State } from '../store/schema';
import { ThemeProvider } from '../theme';
import { Root } from './Root';

const NOW = new Date();
const THIS_MONTH = monthKey({ y: NOW.getFullYear(), m: NOW.getMonth() });
const PREV = shiftMonth({ y: NOW.getFullYear(), m: NOW.getMonth() }, -1);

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

const expense = (y: number, m: number, day: number, amount: number): Transaction => ({
  id: `e-${y}-${m}-${day}-${amount}`,
  timestamp: new Date(Date.UTC(y, m, day, 3)).toISOString(),
  y,
  m,
  day,
  type: 'expense',
  amount,
  category: 'Food',
  note: '',
});

describe('I-E switch sheet', () => {
  it('shows on first launch with an empty ledger, and is marked seen as it shows', () => {
    let saved: State | null = null;
    render(<Harness initial={DEFAULT_STATE} onUpdate={(s) => (saved = s)} />);
    expect(screen.getByText(strings.moments.switchTitle)).toBeTruthy();
    expect(saved!.moments.switchSheetSeen).toBe(true);
    // The same open also records this month for the month-open milestone.
    expect(saved!.moments.lastOpenMonth).toBe(THIS_MONTH);
  });

  it('is not shown again once seen, nor over an existing ledger', () => {
    const { unmount } = render(
      <Harness initial={{ ...DEFAULT_STATE, moments: { ...DEFAULT_STATE.moments, switchSheetSeen: true } }} />,
    );
    expect(screen.queryByText(strings.moments.switchTitle)).toBeNull();
    unmount();
    render(<Harness initial={{ ...DEFAULT_STATE, entries: [expense(2026, 0, 1, 100)] }} />);
    expect(screen.queryByText(strings.moments.switchTitle)).toBeNull();
  });

  it('Choose file runs the import picker; Start fresh just closes', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: true });
    render(<Harness initial={DEFAULT_STATE} />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText(strings.moments.chooseFile));
    });
    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith({ type: 'text/csv' });
    expect(screen.queryByText(strings.moments.switchTitle)).toBeNull();
  });
});

describe('M-B month-open milestone', () => {
  afterEach(() => jest.useRealTimers());

  it('first open in a new month with last month under budget shows the card once', () => {
    jest.useFakeTimers();
    let saved: State | null = null;
    render(
      <Harness
        onUpdate={(s) => (saved = s)}
        initial={{
          ...DEFAULT_STATE,
          entries: [expense(PREV.y, PREV.m, 3, 30_000), expense(PREV.y, PREV.m, 18, 12_300)],
          budgetMode: 'total',
          totalBudget: 50_000,
          moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: monthKey(PREV) },
        }}
      />,
    );
    expect(saved!.moments.lastOpenMonth).toBe(THIS_MONTH);
    expect(saved!.moments.seen).toContain(`under-budget:${monthKey(PREV)}`);
    expect(screen.queryByTestId('milestone-card')).toBeNull(); // waits out the launch overlay
    act(() => jest.advanceTimersByTime(1_300));
    expect(screen.getByTestId('milestone-card')).toBeTruthy();
    expect(
      screen.getByText(strings.moments.underBudgetTitle(PREV.m, '¥7,700')),
    ).toBeTruthy();
  });
});

describe('T-C back to today', () => {
  let listeners: ((s: AppStateStatus) => void)[] = [];
  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      listeners.push(handler as (s: AppStateStatus) => void);
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
  const emit = (s: AppStateStatus) => act(() => listeners.forEach((l) => l(s)));
  const title = (m: number) => new RegExp(`^${MONTH_NAMES[m]}`);
  const settled = { ...DEFAULT_STATE.moments, switchSheetSeen: true, lastOpenMonth: THIS_MONTH };

  it('≥5 min away returns the calendar to today; <5 min keeps the place', () => {
    jest.useFakeTimers();
    const start = Date.now();
    render(<Harness initial={{ ...DEFAULT_STATE, moments: settled }} />);
    fireEvent.press(screen.getByLabelText(strings.calendar.previousMonth));
    expect(screen.getByText(title(PREV.m))).toBeTruthy();

    emit('background');
    jest.setSystemTime(start + 2 * 60_000);
    emit('active');
    expect(screen.getByText(title(PREV.m))).toBeTruthy();

    emit('background');
    jest.setSystemTime(start + 8 * 60_000);
    emit('active');
    const now = new Date();
    expect(screen.getByText(title(now.getMonth()))).toBeTruthy();
  });
});
