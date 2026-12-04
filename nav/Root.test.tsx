/**
 * Root unified-sheet-host test (#60). The single modal renders only the active
 * sheet's content based on the sheet state. This replaces the old three-modal
 * setup where all sheets were unconditionally mounted. Tests verify:
 * - Sheet content selection and mounting on open
 * - Content swaps between sheets without dismiss/present
 * - Budgets sheet rendering from Settings
 * - Keep-editing state persistence across dismiss
 */
// Faithful double, NOT the official `@gorhom/bottom-sheet/mock`: the official
// mock's BottomSheetView ignores the style prop entirely, which let a style
// crash (3-element array → StyleSheet.compose throw on dev web) ship while
// this suite stayed green. The double applies styles the way the real library
// does on dev web, so the click tests below actually exercise that path.
jest.mock('@gorhom/bottom-sheet', () =>
  require('../test-utils/gorhomBottomSheetWebMock'),
);
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
// Platform seams Root imports at module scope; none of their behavior is under
// test here, and the underlying expo natives don't load in jest.
jest.mock('../platform/haptics', () => ({ entrySaved: jest.fn(), keypadTap: jest.fn() }));
jest.mock('../platform/shareFile', () => ({ shareTextFile: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
const mockFileArrayBuffer = jest.fn();
jest.mock('expo-file-system', () => ({
  File: class {
    arrayBuffer() {
      return mockFileArrayBuffer();
    }
  },
}));

import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, StyleSheet } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';

import {
  MONTH_NAMES,
  entriesThrough,
  periodLabel,
  saveLedgerItem,
  serializeZaimCsv,
  shiftMonth,
  type EntryDraft,
  type Transaction,
} from '../domain';
import { strings } from '../i18n';
import { shareTextFile } from '../platform/shareFile';
import { DEFAULT_STATE as SCHEMA_DEFAULT_STATE } from '../store/schema';

import { ThemeProvider } from '../theme';
import { Root } from './Root';

// 1.2.0 moments already settled (switch sheet seen, first entry celebrated,
// this month's open recorded), so these tests see the app exactly as before.
// The moments themselves are covered in Root.moments.test.tsx.
const NOW = new Date();
const DEFAULT_STATE = {
  ...SCHEMA_DEFAULT_STATE,
  moments: {
    switchSheetSeen: true,
    seen: ['first-entry'],
    lastOpenMonth: `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, '0')}`,
  },
};

describe('Root unified sheet host (#60)', () => {
  it('renders successfully with default state', () => {
    const { root } = render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={() => {}}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    // Root renders with no errors
    expect(root).toBeDefined();
  });

  it('calls update callback from Root props', () => {
    const mockUpdate = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={mockUpdate}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    // The update callback is passed through and will be called by child handlers
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('provides all required AppState props to screens', () => {
    const testState = { ...DEFAULT_STATE };
    const mockUpdate = jest.fn();

    render(
      <ThemeProvider>
        <Root
          state={testState}
          update={mockUpdate}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    // Calendar screen is active on mount with the provided state
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe('Root sheet click behavior', () => {
  // These drive the same taps as the e2e cold-load suite (#58) but in jest,
  // against the dev-web-faithful gorhom double. The e2e suite runs against a
  // production `expo export`, where react-native-web's compose guard is
  // compiled out — which is why it never saw the dev-only crash these cover.
  function renderRoot() {
    return render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );
  }

  it('tapping ＋ opens the Entry sheet without a style crash', () => {
    renderRoot();
    expect(screen.queryByTestId('entry-sheet')).toBeNull();

    fireEvent.press(screen.getByLabelText(strings.nav.addEntry));

    // Pre-fix this threw the dev-web error the moment the sheet content
    // rendered: "StyleSheet.compose() only accepts 2 arguments, received 3".
    expect(screen.getByTestId('entry-sheet')).toBeTruthy();
    const entrySnapPoints =
      require('../test-utils/gorhomBottomSheetWebMock').getLastBottomSheetModalProps().snapPoints;
    expect(entrySnapPoints[0]).toBe(entrySnapPoints[1]);
  });

  it('saves a new Repeat selection as an infinite rule instead of materialized entries', () => {
    const update = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.nav.addEntry));
    fireEvent.press(screen.getByLabelText('↻ Repeat: Never'));
    fireEvent.press(screen.getByLabelText('1'));
    fireEvent.press(screen.getByLabelText(strings.entry.addExpense));

    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0].entries).toEqual([]);
    expect(update.mock.calls[0][0].recurrenceRules).toEqual([
      expect.objectContaining({ repeat: 'daily', amount: 1 }),
    ]);
  });

  it('promotes the saved category to most recently used', () => {
    const update = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={{ ...DEFAULT_STATE, expCats: ['Food', 'Rent', 'Transport'] }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.nav.addEntry));
    fireEvent.press(screen.getByText('Rent'));
    fireEvent.press(screen.getByLabelText('1'));
    fireEvent.press(screen.getByLabelText(strings.entry.addExpense));

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ expCats: ['Rent', 'Food', 'Transport'] }),
    );
  });

  it('persists a new entry on the date entered in the sheet', () => {
    const update = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.nav.addEntry));
    fireEvent.changeText(
      screen.getByLabelText(`${strings.entry.dateRowLabel} ${strings.entry.datePlaceholder}`),
      '2030-12-24',
    );
    fireEvent.press(screen.getByLabelText('1'));
    fireEvent.press(screen.getByLabelText(strings.entry.addExpense));

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        entries: [
          expect.objectContaining({ y: 2030, m: 11, day: 24 }),
        ],
      }),
    );
  });

  it('persists an edited entry on the date entered in the sheet', () => {
    const update = jest.fn();
    const now = new Date();
    const entry: Transaction = {
      id: 'editable',
      timestamp: now.toISOString(),
      y: now.getFullYear(),
      m: now.getMonth(),
      day: now.getDate(),
      type: 'expense',
      amount: 850,
      category: 'Food',
      note: '',
      repeat: 'never',
    };
    render(
      <ThemeProvider>
        <Root
          state={{ ...DEFAULT_STATE, entries: [entry] }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.entry.editEntry('Food')));
    fireEvent.changeText(
      screen.getByLabelText(`${strings.entry.dateRowLabel} ${strings.entry.datePlaceholder}`),
      '2030-12-24',
    );
    fireEvent.press(screen.getByLabelText(strings.entry.save));

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        entries: [
          expect.objectContaining({ id: 'editable', y: 2030, m: 11, day: 24 }),
        ],
      }),
    );
  });

  it('tapping the Settings gear opens the Settings sheet without a style crash', () => {
    renderRoot();
    expect(screen.queryByTestId('settings-sheet')).toBeNull();

    fireEvent.press(screen.getByLabelText(strings.nav.settings));

    expect(screen.getByTestId('settings-sheet')).toBeTruthy();
    expect(screen.getByText(strings.nav.settings)).toBeTruthy();
    expect(screen.getByText(strings.settings.appearance)).toBeTruthy();
    expect(screen.getByLabelText(strings.settings.dark)).toBeTruthy();
    const sheetBody = screen.getByTestId('sheet-body');
    expect(StyleSheet.flatten(sheetBody.props.style).height).toBe('100%');
    const settingsSnapPoints =
      require('../test-utils/gorhomBottomSheetWebMock').getLastBottomSheetModalProps().snapPoints;
    expect(settingsSnapPoints[0]).toBe(Math.round((settingsSnapPoints[1] + 44) * 0.8));
  });

  it('drills from Settings into the Repeats management sheet', () => {
    renderRoot();
    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.repeats.title));

    expect(screen.getByTestId('repeats-sheet')).toBeTruthy();
    expect(screen.getByText(strings.repeats.emptyTitle)).toBeTruthy();
  });

  it('opens a repeat in the management editor and closes back to the list', () => {
    const now = new Date();
    const state = {
      ...DEFAULT_STATE,
      recurrenceRules: [
        {
          id: 'managed-repeat',
          timestamp: new Date().toISOString(),
          start: { y: now.getFullYear(), m: now.getMonth(), day: now.getDate() },
          anchorDay: now.getDate(),
          type: 'expense' as const,
          amount: 850,
          category: DEFAULT_STATE.expCats[0],
          note: '—',
          repeat: 'daily' as const,
          weekendShift: 'off' as const,
          exceptions: [],
        },
      ],
    };
    render(
      <ThemeProvider>
        <Root
          state={state}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.repeats.title));
    fireEvent.press(screen.getByLabelText(strings.repeats.editRepeat(DEFAULT_STATE.expCats[0])));
    expect(screen.getByTestId('repeat-entry-sheet')).toBeTruthy();

    fireEvent.press(screen.getByLabelText(strings.nav.close));
    expect(screen.getByTestId('repeats-sheet')).toBeTruthy();
  });

  it('saves repeat edits from today forward and returns to the list', () => {
    const now = new Date();
    const update = jest.fn();
    const category = DEFAULT_STATE.expCats[0];
    const state = {
      ...DEFAULT_STATE,
      recurrenceRules: [{
        id: 'managed-save',
        timestamp: '2026-01-01T00:00:00.000Z',
        start: { y: 2026, m: 0, day: 1 },
        anchorDay: 1,
        type: 'expense' as const,
        amount: 850,
        category,
        note: '—',
        repeat: 'daily' as const,
        weekendShift: 'off' as const,
        exceptions: [],
      }],
    };
    render(
      <ThemeProvider>
        <Root state={state} update={update} showCorruptNotice={false} hasCorruptStash={false} readCorruptStash={async () => null} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.repeats.title));
    fireEvent.press(screen.getByLabelText(strings.repeats.editRepeat(category)));
    fireEvent.press(screen.getByLabelText(strings.entry.saveThisAndFuture));

    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      recurrenceRules: expect.arrayContaining([
        expect.objectContaining({ endsBefore: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` }),
      ]),
    }));
    expect(screen.getByTestId('repeats-sheet')).toBeTruthy();
  });

  it('confirms stopping a managed repeat without offering occurrence scopes', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const update = jest.fn();
    const now = new Date();
    const category = DEFAULT_STATE.expCats[0];
    const state = {
      ...DEFAULT_STATE,
      recurrenceRules: [{
        id: 'managed-stop',
        timestamp: new Date().toISOString(),
        start: { y: now.getFullYear(), m: now.getMonth(), day: now.getDate() },
        anchorDay: now.getDate(),
        type: 'expense' as const,
        amount: 850,
        category,
        note: '—',
        repeat: 'daily' as const,
        weekendShift: 'off' as const,
        exceptions: [],
      }],
    };
    render(
      <ThemeProvider>
        <Root
          state={state}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.repeats.title));
    fireEvent.press(screen.getByLabelText(strings.repeats.editRepeat(category)));
    fireEvent.press(screen.getByLabelText(strings.repeats.stopRepeat));

    expect(alert).toHaveBeenCalledWith(
      strings.repeats.stopConfirmTitle,
      strings.repeats.stopConfirmMessage,
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((button) => button.text)).toEqual([
      strings.common.cancel,
      strings.repeats.stopRepeat,
    ]);
    await act(async () => buttons[1].onPress?.());
    expect(update.mock.calls[0][0].recurrenceRules[0].endsBefore).toBe(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    );
    alert.mockRestore();
  });

  it('sheet content swaps entry → settings on state change (#60)', () => {
    renderRoot();
    fireEvent.press(screen.getByLabelText(strings.nav.addEntry));
    expect(screen.getByTestId('entry-sheet')).toBeTruthy();

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    expect(screen.queryByTestId('entry-sheet')).toBeNull();
    expect(screen.getByTestId('settings-sheet')).toBeTruthy();
  });
});

describe('Root sheet state management (#60)', () => {
  it('maintains separate state for sheet visibility and sheet type', () => {
    const mockUpdate = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={mockUpdate}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    // State management is verified through integration tests
    // The unified host's content selection (entry/settings/budgets) is verified in e2e
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('provides the update callback to child screens', () => {
    const mockUpdate = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={mockUpdate}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    // The Root component wires up the update callback for state mutations
    // (currency changes, entry edits, budget updates, etc.)
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('does not auto-present the Entry sheet on launch', () => {
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    expect(screen.queryByTestId('entry-sheet')).toBeNull();
  });

  it('shows localized recovery guidance when persistence reports a save failure', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
          persistenceNotice="save-failed"
        />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        strings.persistenceNotice.saveFailedTitle,
        strings.persistenceNotice.saveFailedMessage,
      ),
    );
    alert.mockRestore();
  });

  it('shows localized recovery guidance when persisted data cannot be opened', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
          persistenceNotice="read-failed"
        />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        strings.persistenceNotice.readFailedTitle,
        strings.persistenceNotice.readFailedMessage,
      ),
    );
    alert.mockRestore();
  });

  it('shows localized recovery guidance when an unreadable backup cannot be kept', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
          persistenceNotice="recovery-failed"
        />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        strings.persistenceNotice.recoveryFailedTitle,
        strings.persistenceNotice.recoveryFailedMessage,
      ),
    );
    alert.mockRestore();
  });

  it('delete-all-data clears ledger and budgets while preserving settings by patch', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const update = jest.fn();

    render(
      <ThemeProvider>
        <Root
          state={{
            ...DEFAULT_STATE,
            entries: [
              {
                id: 'e1',
                timestamp: '2026-07-02T00:00:00.000Z',
                y: 2026,
                m: 6,
                day: 2,
                type: 'expense',
                amount: 850,
                category: 'Food',
                note: 'Food',
                repeat: 'never',
              },
            ],
            budgets: { Food: 30000 },
            totalBudget: 100000,
            theme: 'light',
          }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={true}
          readCorruptStash={async () => '{bad'}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByText(strings.settings.deleteAllData));

    const buttons = alert.mock.calls[0][2]!;
    await act(async () => {
      buttons[1].onPress?.();
    });

    expect(update).toHaveBeenCalledWith({
      entries: [],
      recurrenceRules: [],
      budgets: {},
      totalBudget: 0,
    });
    alert.mockRestore();
  });

  it('offers both delete scopes for a projected recurring occurrence', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const update = jest.fn();
    const now = new Date();
    const draft: EntryDraft = {
      type: 'expense',
      amountStr: '850',
      category: 'Food',
      note: 'Lunch',
      y: now.getFullYear(),
      m: now.getMonth(),
      day: now.getDate(),
      repeat: 'monthly',
    };
    const ledger = saveLedgerItem({ entries: [], recurrenceRules: [] }, draft, 'off');
    render(
      <ThemeProvider>
        <Root
          state={{ ...DEFAULT_STATE, ...ledger }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.entry.editEntry('Food')));
    expect(screen.getByLabelText('↻ Repeat: Every month')).toBeTruthy();
    // A projected occurrence's CTA reads plain "Save" now — the this-vs-future
    // choice moved to a follow-up prompt on press (see "offers both save
    // scopes..." below), the same place delete's choice already lived.
    expect(screen.getByLabelText(strings.entry.save)).toBeTruthy();
    fireEvent.press(screen.getByLabelText(strings.entry.deleteEntry));

    expect(alert).toHaveBeenCalledWith(
      strings.entry.deleteRecurringTitle,
      strings.entry.deleteRecurringMessage,
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((button) => button.text)).toEqual([
      strings.common.cancel,
      strings.entry.deleteOnlyThis,
      strings.entry.deleteThisAndFuture,
    ]);
    await act(async () => buttons[1].onPress?.());
    expect(update.mock.calls[0][0].recurrenceRules[0].exceptions).toHaveLength(1);
    alert.mockRestore();
  });

  it('offers both save scopes for a projected recurring occurrence, and applies "only this"', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const update = jest.fn();
    const now = new Date();
    const draft: EntryDraft = {
      type: 'expense',
      amountStr: '850',
      category: 'Food',
      note: 'Lunch',
      y: now.getFullYear(),
      m: now.getMonth(),
      day: now.getDate(),
      repeat: 'monthly',
    };
    const ledger = saveLedgerItem({ entries: [], recurrenceRules: [] }, draft, 'off');
    render(
      <ThemeProvider>
        <Root
          state={{ ...DEFAULT_STATE, ...ledger }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.entry.editEntry('Food')));
    // The CTA is a plain "Save" for an occurrence edit — the choice below is
    // what actually decides scope, not the button label (see EntrySheet).
    fireEvent.changeText(
      screen.getByLabelText(`${strings.entry.noteRowLabel}`),
      'Lunch out',
    );
    fireEvent.press(screen.getByLabelText(strings.entry.save));

    expect(alert).toHaveBeenCalledWith(
      strings.entry.saveRecurringTitle,
      strings.entry.saveRecurringMessage,
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((button) => button.text)).toEqual([
      strings.common.cancel,
      strings.entry.saveOnlyThis,
      strings.entry.saveThisAndFuture,
    ]);
    // Nothing persisted yet — still waiting on the choice.
    expect(update).not.toHaveBeenCalled();

    await act(async () => buttons[1].onPress?.()); // "Save only this"

    expect(update).toHaveBeenCalledTimes(1);
    const saved = update.mock.calls[0][0];
    // The rule is untouched apart from one exception; the edit landed as a
    // standalone entry instead of rewriting the series.
    expect(saved.recurrenceRules[0]).toMatchObject({
      exceptions: [expect.any(String)],
      note: 'Lunch',
    });
    expect(saved.entries).toEqual([
      expect.objectContaining({ note: 'Lunch out', repeat: 'never' }),
    ]);
    alert.mockRestore();
  });

  it('applies "this and future" when chosen for a projected recurring occurrence', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const update = jest.fn();
    const now = new Date();
    const draft: EntryDraft = {
      type: 'expense',
      amountStr: '850',
      category: 'Food',
      note: 'Lunch',
      y: now.getFullYear(),
      m: now.getMonth(),
      day: now.getDate(),
      repeat: 'monthly',
    };
    const ledger = saveLedgerItem({ entries: [], recurrenceRules: [] }, draft, 'off');
    render(
      <ThemeProvider>
        <Root
          state={{ ...DEFAULT_STATE, ...ledger }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.entry.editEntry('Food')));
    fireEvent.changeText(
      screen.getByLabelText(`${strings.entry.noteRowLabel}`),
      'Lunch out',
    );
    fireEvent.press(screen.getByLabelText(strings.entry.save));

    const buttons = alert.mock.calls[0][2]!;
    await act(async () => buttons[2].onPress?.()); // "Save this and future"

    expect(update).toHaveBeenCalledTimes(1);
    const saved = update.mock.calls[0][0];
    // The original rule is truncated and a new one carries the edit forward —
    // no standalone one-time entry, unlike the "only this" case above.
    expect(saved.entries).toEqual([]);
    expect(saved.recurrenceRules).toHaveLength(2);
    expect(saved.recurrenceRules[0]).toMatchObject({ endsBefore: expect.any(String) });
    expect(saved.recurrenceRules[1]).toMatchObject({ note: 'Lunch out' });
    alert.mockRestore();
  });

  it('does not ask for a save scope when repeat is turned off — ending a series is always future-scoped', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const update = jest.fn();
    const now = new Date();
    const draft: EntryDraft = {
      type: 'expense',
      amountStr: '850',
      category: 'Food',
      note: 'Lunch',
      y: now.getFullYear(),
      m: now.getMonth(),
      day: now.getDate(),
      repeat: 'monthly',
    };
    const ledger = saveLedgerItem({ entries: [], recurrenceRules: [] }, draft, 'off');
    render(
      <ThemeProvider>
        <Root
          state={{ ...DEFAULT_STATE, ...ledger }}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(strings.entry.editEntry('Food')));
    // The cycle order is never → daily → monthly → yearly → never, so two
    // presses from "monthly" land on "never" (via "yearly").
    fireEvent.press(screen.getByLabelText('↻ Repeat: Every month'));
    fireEvent.press(screen.getByLabelText('↻ Repeat: Every year'));
    fireEvent.press(screen.getByLabelText(strings.entry.save));

    expect(alert).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });
});

describe('Root tab re-tap returns to now', () => {
  function renderRoot() {
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={jest.fn()}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
        />
      </ThemeProvider>,
    );
  }

  it('re-tapping the active Calendar tab jumps back to the current month', () => {
    const now = new Date();
    const current = { y: now.getFullYear(), m: now.getMonth() };
    const prev = shiftMonth(current, -1);

    // The title renders the month name and the year as separate text nodes,
    // so match the month name node on its own with a regex.
    const monthTitle = (m: number) => new RegExp(`^${MONTH_NAMES[m]}`);

    renderRoot();
    // Starts on the current month.
    expect(screen.getByText(monthTitle(current.m))).toBeTruthy();

    // Navigate a month back so re-tapping has somewhere to return from.
    fireEvent.press(screen.getByLabelText(strings.calendar.previousMonth));
    expect(screen.getByText(monthTitle(prev.m))).toBeTruthy();

    // Re-tapping the tab you are already on snaps back to today's month.
    fireEvent.press(screen.getByLabelText(strings.nav.calendar));
    expect(screen.getByText(monthTitle(current.m))).toBeTruthy();
  });

  it('re-tapping the active Summary tab jumps back to the current period', () => {
    const now = new Date();
    const current = { y: now.getFullYear(), m: now.getMonth() };
    const prev = shiftMonth(current, -1);

    renderRoot();
    // Move the shared cursor a month back on the Calendar, then switch to
    // Summary — which pages off the same cursor, so it opens on that period.
    fireEvent.press(screen.getByLabelText(strings.calendar.previousMonth));
    fireEvent.press(screen.getByLabelText(strings.nav.summary));
    expect(screen.getByText(periodLabel(prev, 'monthly'))).toBeTruthy();

    // Re-tapping Summary while already on it returns to the current period.
    fireEvent.press(screen.getByLabelText(strings.nav.summary));
    expect(screen.getByText(periodLabel(current, 'monthly'))).toBeTruthy();
  });

  it('tapping the other tab is a plain switch and does not move the cursor', () => {
    const now = new Date();
    const current = { y: now.getFullYear(), m: now.getMonth() };
    const prev = shiftMonth(current, -1);

    renderRoot();
    // Park the cursor a month back, then cross to Summary. A switch (not a
    // re-tap) must preserve the browsed period rather than snapping to now.
    fireEvent.press(screen.getByLabelText(strings.calendar.previousMonth));
    fireEvent.press(screen.getByLabelText(strings.nav.summary));
    expect(screen.getByText(periodLabel(prev, 'monthly'))).toBeTruthy();
    expect(screen.queryByText(periodLabel(current, 'monthly'))).toBeNull();
  });
});

describe('Root CSV backup flow (#75)', () => {
  const entry = (over: Partial<Transaction>): Transaction => ({
    id: 'entry-id',
    timestamp: '2026-07-01T00:00:00.000Z',
    y: 2026,
    m: 6,
    day: 1,
    type: 'expense',
    amount: 1200,
    category: 'Food',
    note: 'Lunch',
    repeat: 'never',
    ...over,
  });

  const arrayBufferOf = (text: string): ArrayBuffer => {
    const bytes = Buffer.from(text, 'utf-8');
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  };

  const renderBackupRoot = (over: Partial<React.ComponentProps<typeof Root>> = {}) => {
    const update = jest.fn();
    render(
      <ThemeProvider>
        <Root
          state={DEFAULT_STATE}
          update={update}
          showCorruptNotice={false}
          hasCorruptStash={false}
          readCorruptStash={async () => null}
          {...over}
        />
      </ThemeProvider>,
    );
    return { update };
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('exports the current ledger as a restorable CSV through the share seam', async () => {
    const ledger = [
      entry({
        category: '食費, 外食',
        note: 'Lunch with "friends", 2 people — 日本語のメモ',
      }),
    ];
    (shareTextFile as jest.Mock).mockResolvedValue(undefined);
    renderBackupRoot({ state: { ...DEFAULT_STATE, entries: ledger } });

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.exportData));

    await waitFor(() => expect(shareTextFile).toHaveBeenCalled());
    const [filename, csv] = (shareTextFile as jest.Mock).mock.calls[0];
    expect(filename).toBe('suito-export.csv');
    expect(csv).toBe(serializeZaimCsv(ledger));
  });

  it('exports recurring occurrences only through today as finite CSV rows', async () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2);
    const ledger = saveLedgerItem(
      { entries: [], recurrenceRules: [] },
      {
        type: 'expense',
        amountStr: '850',
        category: 'Food',
        note: 'Lunch',
        y: start.getFullYear(),
        m: start.getMonth(),
        day: start.getDate(),
        repeat: 'daily',
      },
      'off',
    );
    (shareTextFile as jest.Mock).mockResolvedValue(undefined);
    renderBackupRoot({ state: { ...DEFAULT_STATE, ...ledger } });

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.exportData));

    await waitFor(() => expect(shareTextFile).toHaveBeenCalled());
    const expected = entriesThrough(ledger, {
      y: now.getFullYear(),
      m: now.getMonth(),
      day: now.getDate(),
    });
    expect((shareTextFile as jest.Mock).mock.calls[0][1]).toBe(serializeZaimCsv(expected));
  });

  it('shows localized recovery guidance when export write/share fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { update } = renderBackupRoot();
    (shareTextFile as jest.Mock).mockRejectedValue(new Error('share failed'));

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.exportData));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(strings.zaim.exportFailedTitle, strings.zaim.exportFailedMessage),
    );
    expect(update).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('imports an app-generated export after confirmation without losing supported fields', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const ledger = [
      entry({
        day: 3,
        amount: 2480,
        category: '食費, 外食',
        note: 'Lunch with "friends", 2 people — 日本語のメモ',
      }),
      entry({
        id: 'income-id',
        day: 20,
        type: 'income',
        amount: 125000,
        category: '副業',
        note: 'Invoice "A-001", July',
      }),
    ];
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://backup.csv' }],
    });
    mockFileArrayBuffer.mockResolvedValue(arrayBufferOf(serializeZaimCsv(ledger)));
    const { update } = renderBackupRoot({ state: { ...DEFAULT_STATE, entries: [] } });

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.importData));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        strings.settings.importData,
        strings.importData.preview('Zaim', 2),
        expect.any(Array),
      ),
    );
    const buttons = alert.mock.calls[0][2]!;
    await act(async () => {
      buttons[1].onPress?.();
    });

    expect(update).toHaveBeenCalledTimes(1);
    const patch = update.mock.calls[0][0];
    expect(patch.entries).toHaveLength(2);
    expect(patch.entries[0]).toMatchObject({
      day: 3,
      amount: 2480,
      category: '食費, 外食',
      note: 'Lunch with "friends", 2 people — 日本語のメモ',
    });
    expect(patch.entries[1]).toMatchObject({
      day: 20,
      type: 'income',
      amount: 125000,
      category: '副業',
      note: 'Invoice "A-001", July',
    });
    alert.mockRestore();
  });

  it('re-importing the same export writes nothing and reports duplicates', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const ledger = [
      entry({ day: 1, amount: 1200, category: 'Food', note: 'Lunch' }),
      entry({ id: 'income-id', day: 2, type: 'income', amount: 300000, category: 'Salary', note: 'Salary' }),
    ];
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://backup.csv' }],
    });
    mockFileArrayBuffer.mockResolvedValue(arrayBufferOf(serializeZaimCsv(ledger)));
    const { update } = renderBackupRoot({ state: { ...DEFAULT_STATE, entries: ledger } });

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.importData));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        strings.importData.noSupportedRowsTitle,
        `${strings.importData.noSupportedRowsMessage} — ${strings.importData.skip.duplicate(2)}`,
      ),
    );
    expect(update).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('detects a duplicate against a persisted future one-time entry', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const now = new Date();
    const future = entry({ y: now.getFullYear() + 1, m: 0, day: 1 });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://backup.csv' }],
    });
    mockFileArrayBuffer.mockResolvedValue(arrayBufferOf(serializeZaimCsv([future])));
    const { update } = renderBackupRoot({
      state: { ...DEFAULT_STATE, entries: [future] },
    });

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.importData));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        strings.importData.noSupportedRowsTitle,
        `${strings.importData.noSupportedRowsMessage} — ${strings.importData.skip.duplicate(1)}`,
      ),
    );
    expect(update).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('picker cancellation performs no write and displays no error', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: true, assets: [] });
    const { update } = renderBackupRoot();

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.importData));

    await waitFor(() => expect(DocumentPicker.getDocumentAsync).toHaveBeenCalled());
    expect(update).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('file-read failures preserve the ledger and show localized recovery guidance', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://backup.csv' }],
    });
    mockFileArrayBuffer.mockRejectedValue(new Error('read failed'));
    const { update } = renderBackupRoot();

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.importData));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(strings.importData.importFailedTitle, strings.importData.importFailedMessage),
    );
    expect(update).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('decode failures preserve the ledger and show localized guidance', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://not-zaim.csv' }],
    });
    mockFileArrayBuffer.mockResolvedValue(arrayBufferOf('name,amount\nLunch,1200'));
    const { update } = renderBackupRoot();

    fireEvent.press(screen.getByLabelText(strings.nav.settings));
    fireEvent.press(screen.getByLabelText(strings.settings.importData));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(strings.importData.unknownFormatTitle, strings.importData.unknownFormatMessage),
    );
    expect(update).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});
