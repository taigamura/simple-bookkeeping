/**
 * EntrySheet fidelity test (design §6–§8): sentence-case CTA label that flips
 * with the type toggle and is disabled at amount 0; Note is an editable text
 * field whose value is included in the saved draft.
 */
import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { type Transaction } from '../domain';
import { ThemeProvider } from '../theme';
import { entryCompactScale, EntrySheet, MIN_COMPACT_SCALE } from './EntrySheet';

const renderSheet = (props: Partial<React.ComponentProps<typeof EntrySheet>> = {}) =>
  render(
    <ThemeProvider>
      <EntrySheet
        expCats={['Food', 'Rent']}
        incCats={['Salary', 'Gift']}
        y={2026}
        m={6}
        day={2}
        today={{ y: 2026, m: 6, day: 26 }}
        symbol="¥"
        onSave={() => {}}
        onClose={() => {}}
        {...props}
      />
    </ThemeProvider>,
  );

const editingEntry = (over: Partial<Transaction> = {}): Transaction => ({
  id: 'e1',
  timestamp: '2026-07-02T00:00:00.000Z',
  y: 2026,
  m: 6,
  day: 2,
  type: 'expense',
  amount: 1200,
  category: 'Rent',
  note: 'Card',
  repeat: 'never',
  ...over,
});

describe('EntrySheet', () => {
  it('keeps ordinary phones at normal size and reserves the compact floor for short screens', () => {
    expect(entryCompactScale(932, 50)).toBeGreaterThan(0.9);
    expect(entryCompactScale(932, 50)).toBeLessThanOrEqual(1);
    expect(entryCompactScale(480, 50)).toBe(MIN_COMPACT_SCALE);
  });

  // The form is now a scrollable body plus a pinned footer holding the CTA, so
  // the height it asks the host for is the sum of the two — the sheet has to be
  // tall enough to show the button, not just the fields above it.
  const layout = (testID: string, height: number) =>
    fireEvent(screen.getByTestId(testID), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
    });

  it('reports body + pinned footer as the height it needs from the sheet host', () => {
    const onContentHeightChange = jest.fn();
    renderSheet({ onContentHeightChange });
    layout('entry-content', 640);
    layout('entry-footer', 70);
    expect(onContentHeightChange).toHaveBeenLastCalledWith(710);
  });

  it('waits for both halves before reporting, so the host never sizes to a partial form', () => {
    // A body-only measurement would ask for a sheet exactly too short to show
    // the CTA — the original bug this structure exists to prevent.
    const onContentHeightChange = jest.fn();
    renderSheet({ onContentHeightChange });
    layout('entry-content', 640);
    expect(onContentHeightChange).not.toHaveBeenCalled();
  });

  it('keeps the CTA outside the scrollable body so it cannot be scrolled away', () => {
    renderSheet();
    const footer = screen.getByTestId('entry-footer');
    const cta = screen.getByLabelText('Add expense');
    // Walk up from the CTA: it must reach the pinned footer, never the body.
    let node: typeof cta | null = cta;
    const ancestors: unknown[] = [];
    while (node) {
      ancestors.push(node);
      node = node.parent;
    }
    expect(ancestors).toContain(footer);
    expect(ancestors).not.toContain(screen.getByTestId('entry-content'));
  });

  it('shows a sentence-case CTA that is disabled until an amount is entered', () => {
    renderSheet();
    const cta = screen.getByLabelText('Add expense');
    expect(cta.props.accessibilityState.disabled).toBe(true);
  });

  it('flips the CTA label when the type toggle switches to Income', () => {
    renderSheet();
    fireEvent.press(screen.getByLabelText('Income'));
    expect(screen.getByLabelText('Add income')).toBeTruthy();
  });

  it('accepts an arbitrary note and includes it in the saved draft', () => {
    const onSave = jest.fn();
    renderSheet({ onSave });

    fireEvent.changeText(screen.getByLabelText('Note'), 'Lunch with friends');
    fireEvent.press(screen.getByLabelText('1'));
    fireEvent.press(screen.getByLabelText('Add expense'));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ note: 'Lunch with friends' }),
      'after',
    );
  });

  it('defaults a new entry date to the calendar selection', () => {
    renderSheet();
    const dateInput = screen.getByLabelText('Date YYYY-MM-DD');
    expect(dateInput.props.value).toBe('2026-07-02');
    expect(StyleSheet.flatten(dateInput.props.style).fontFamily).toBe(
      'JetBrainsMono_600SemiBold',
    );
  });

  it('can use today without changing the calendar selection first', () => {
    renderSheet();
    fireEvent.press(screen.getByLabelText('Use today'));
    expect(screen.getByLabelText('Date YYYY-MM-DD').props.value).toBe('2026-07-26');
  });

  it('saves a new entry on the separately entered date', () => {
    const onSave = jest.fn();
    renderSheet({ onSave });

    fireEvent.changeText(screen.getByLabelText('Date YYYY-MM-DD'), '2026-08-15');
    fireEvent.press(screen.getByLabelText('1'));
    fireEvent.press(screen.getByLabelText('Add expense'));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ y: 2026, m: 7, day: 15 }),
      'after',
    );
  });

  it('does not save an invalid date', () => {
    renderSheet();
    fireEvent.changeText(screen.getByLabelText('Date YYYY-MM-DD'), '2026-02-30');
    fireEvent.press(screen.getByLabelText('1'));

    expect(screen.getByText('Enter a valid date.')).toBeTruthy();
    expect(screen.getByLabelText('Add expense').props.accessibilityState.disabled).toBe(true);
  });

  it('defaults the Repeat row to Never', () => {
    renderSheet();
    expect(screen.getByLabelText('↻ Repeat: Never')).toBeTruthy();
  });

  it('announces repeat value and its unbounded start-date behavior', () => {
    renderSheet();
    const repeat = screen.getByLabelText('↻ Repeat: Never');
    expect(repeat.props.accessibilityValue.text).toBe('Never');
    expect(repeat.props.accessibilityHint).toContain('no end date');
  });

  it('renders no ad card (Premium/ads stripped for v1, #23)', () => {
    renderSheet();
    expect(screen.queryByLabelText('Sponsored ad')).toBeNull();
  });
});

describe('EntrySheet (edit mode, #43)', () => {
  it('prefills from the edited entry (amount, note) and shows an enabled Save CTA', () => {
    renderSheet({ editing: editingEntry() });
    expect(screen.getByText('¥1,200')).toBeTruthy();
    expect(screen.getByLabelText('Note').props.value).toBe('Card');
    expect(screen.getByLabelText('Date YYYY-MM-DD').props.value).toBe('2026-07-02');
    const cta = screen.getByLabelText('Save');
    expect(cta.props.accessibilityState.disabled).toBe(false);
  });

  it('saves an edited entry on the separately entered date', () => {
    const onSave = jest.fn();
    renderSheet({ editing: editingEntry(), onSave });

    fireEvent.changeText(screen.getByLabelText('Date YYYY-MM-DD'), '2026-08-15');
    fireEvent.press(screen.getByLabelText('Save'));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ y: 2026, m: 7, day: 15 }),
      'after',
    );
  });

  it('prefills the selected category chip', () => {
    renderSheet({ editing: editingEntry() });
    const chip = screen.getByRole('radio', { name: 'Rent' });
    expect(chip.props.accessibilityState.selected).toBe(true);
    expect(chip.props.accessibilityValue.text).toBe('Selected');
  });

  it('prefills Repeat and weekend handling for a recurring edit', () => {
    renderSheet({ editing: editingEntry({ repeat: 'monthly' }) });
    expect(screen.getByLabelText('↻ Repeat: Every month')).toBeTruthy();
    expect(screen.getByLabelText('If on weekend: Move to Monday')).toBeTruthy();
    expect(screen.getByLabelText('Save this and future')).toBeTruthy();
  });

  it('applies an initialRepeat preset on open over a one-time entry (Calendar repeat suggestion)', () => {
    const onSave = jest.fn();
    renderSheet({ editing: editingEntry(), initialRepeat: 'monthly', onSave });
    expect(screen.getByLabelText('↻ Repeat: Every month')).toBeTruthy();
  });

  it('without initialRepeat a one-time edit keeps Never', () => {
    renderSheet({ editing: editingEntry() });
    expect(screen.getByLabelText('↻ Repeat: Never')).toBeTruthy();
  });

  it('shows a plain Save for a projected occurrence — the scope choice is a follow-up, not the label', () => {
    renderSheet({
      editing: editingEntry({
        repeat: 'monthly',
        occurrence: {
          ruleId: 'r1',
          scheduled: { y: 2026, m: 6, day: 2 },
          weekendShift: 'after',
        },
      }),
    });
    expect(screen.getByLabelText('Save')).toBeTruthy();
    expect(screen.queryByLabelText('Save this and future')).toBeNull();
  });

  it('keeps "Save this and future" for an occurrence edit in repeat management', () => {
    // Settings → Repeats edits the series itself; there is no "just this
    // once" reading there, so it never gets the follow-up choice and the
    // label should keep saying what it actually does.
    renderSheet({
      editing: editingEntry({
        repeat: 'monthly',
        occurrence: {
          ruleId: 'r1',
          scheduled: { y: 2026, m: 6, day: 2 },
          weekendShift: 'after',
        },
      }),
      repeatManagement: true,
      onDelete: () => {},
    });
    expect(screen.getByLabelText('Save this and future')).toBeTruthy();
  });

  it('fires onDelete with the edited occurrence when Delete is pressed', () => {
    const onDelete = jest.fn();
    const editing = editingEntry();
    renderSheet({ editing, onDelete });
    fireEvent.press(screen.getByLabelText('Delete entry'));
    expect(onDelete).toHaveBeenCalledWith(editing);
  });

  it('gives Delete a full iOS touch target above the sheet edge', () => {
    renderSheet({ editing: editingEntry(), onDelete: () => {} });
    const deleteAction = screen.getByLabelText('Delete entry');
    const style = StyleSheet.flatten(deleteAction.props.style) as ViewStyle;

    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.marginBottom).toBeGreaterThanOrEqual(8);
  });

  it('saves the draft (unchanged fields) for the host to overwrite', () => {
    const onSave = jest.fn();
    renderSheet({ editing: editingEntry(), onSave });
    fireEvent.press(screen.getByLabelText('Save'));
    expect(onSave).toHaveBeenCalledTimes(1);
    const [draft] = onSave.mock.calls[0];
    expect(draft).toMatchObject({ type: 'expense', amountStr: '1200', category: 'Rent', note: 'Card' });
  });

  it('shows the additive CTA and no Delete action in create mode', () => {
    renderSheet();
    expect(screen.getByLabelText('Add expense')).toBeTruthy();
    expect(screen.queryByLabelText('Delete entry')).toBeNull();
  });
});

describe('EntrySheet (repeat management)', () => {
  it('cycles recurring cadences without offering Never and uses a Stop repeat action', () => {
    renderSheet({
      editing: editingEntry({ repeat: 'yearly' }),
      repeatManagement: true,
      onDelete: () => {},
    });

    fireEvent.press(screen.getByLabelText('↻ Repeat: Every year'));
    expect(screen.getByLabelText('↻ Repeat: Every day')).toBeTruthy();
    expect(screen.queryByText('Never')).toBeNull();
    expect(screen.getByLabelText('Stop repeat')).toBeTruthy();
  });

  it('requires a current category when the saved category was removed', () => {
    renderSheet({
      editing: editingEntry({ category: 'Old category', repeat: 'monthly' }),
      repeatManagement: true,
    });

    expect(screen.getByText('Choose a current category before saving.')).toBeTruthy();
    expect(screen.getByLabelText('Save this and future').props.accessibilityState.disabled).toBe(true);

    fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    expect(screen.getByLabelText('Save this and future').props.accessibilityState.disabled).toBe(false);
  });
});

describe('EntrySheet keypad chain (K-D)', () => {
  const press = (...labels: string[]) => labels.forEach((l) => fireEvent.press(screen.getByLabelText(l)));
  const text = (id: string) => {
    const children = screen.getByTestId(id).props.children;
    return Array.isArray(children) ? children.join('') : String(children ?? '');
  };

  it('a pending operator shows in the hero; the chain and preview keep the sum visible', () => {
    renderSheet();
    press('1', '2', '0', '0', 'Add', '3', '0', '0', 'Multiply');
    expect(text('entry-hero')).toBe('×');
    expect(text('entry-chain')).toBe('1,200 + 300');
    expect(text('entry-preview')).toBe('= ¥1,500');
  });

  it('the next operand takes the hero; the preview follows × precedence', () => {
    renderSheet();
    press('1', '2', '0', '0', 'Add', '3', '0', '0', 'Multiply', '2');
    expect(text('entry-hero')).toBe('¥2');
    expect(text('entry-chain')).toBe('1,200 + 300 ×');
    expect(text('entry-preview')).toBe('= ¥1,800');
  });

  it('no preview for a single operand', () => {
    renderSheet();
    press('5', '0');
    expect(text('entry-hero')).toBe('¥50');
    expect(screen.queryByTestId('entry-preview')).toBeNull();
  });

  it('saves the evaluated total of the chain', () => {
    const onSave = jest.fn();
    renderSheet({ onSave });
    press('1', '2', '0', '0', 'Add', '3', '0', '0', 'Multiply', '2', 'Add expense');
    expect(onSave.mock.calls[0][0].amountStr).toBe('1200+300×2');
  });
});

describe('EntrySheet categories (C-C)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const radios = () => screen.getAllByRole('radio').map((r) => {
    const label = r.findAll((n) => typeof n.props.children === 'string')[0];
    return label?.props.children as string;
  });

  it('+ New commits a trimmed name, selects it and asks the host to persist it', () => {
    const onAddCategory = jest.fn();
    renderSheet({ onAddCategory });
    fireEvent.press(screen.getByRole('button', { name: 'New category' }));
    const field = screen.getByLabelText('New category');
    fireEvent.changeText(field, '  Pets ');
    fireEvent(field, 'submitEditing');
    expect(onAddCategory).toHaveBeenCalledWith('expense', 'Pets');
    expect(screen.getByRole('radio', { name: 'Pets' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('+ New')).toBeTruthy();
  });

  it('+ New with an existing name (any case) selects it without adding', () => {
    const onAddCategory = jest.fn();
    renderSheet({ onAddCategory });
    fireEvent.press(screen.getByRole('button', { name: 'New category' }));
    const field = screen.getByLabelText('New category');
    fireEvent.changeText(field, 'rent');
    fireEvent(field, 'submitEditing');
    expect(onAddCategory).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Rent' }).props.accessibilityState.selected).toBe(true);
  });

  it('a note keyword selects that category, moves it first and shows the marker', () => {
    renderSheet({ expCats: ['Food', 'Rent', 'Transport'] });
    fireEvent.changeText(screen.getByLabelText('Note'), 'train');
    expect(screen.queryByText('✦ Suggested from your note')).toBeNull();
    act(() => jest.advanceTimersByTime(400));
    expect(screen.getByRole('radio', { name: 'Transport' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('✦ Suggested from your note')).toBeTruthy();
    expect(radios().filter((r) => ['Food', 'Rent', 'Transport'].includes(r))[0]).toBe('Transport');
  });

  it('history beats keywords', () => {
    renderSheet({
      expCats: ['Food', 'Rent', 'Transport'],
      history: [{ note: 'train', category: 'Rent', type: 'expense' }],
    });
    fireEvent.changeText(screen.getByLabelText('Note'), 'Train');
    act(() => jest.advanceTimersByTime(400));
    expect(screen.getByRole('radio', { name: 'Rent' }).props.accessibilityState.selected).toBe(true);
  });

  it('a manual chip tap clears the marker and stops further auto-picks', () => {
    renderSheet({ expCats: ['Food', 'Rent', 'Transport'] });
    fireEvent.changeText(screen.getByLabelText('Note'), 'train');
    act(() => jest.advanceTimersByTime(400));
    fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    expect(screen.queryByText('✦ Suggested from your note')).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Note'), 'rent payment');
    act(() => jest.advanceTimersByTime(400));
    expect(screen.getByRole('radio', { name: 'Food' }).props.accessibilityState.selected).toBe(true);
  });

  it('opening an existing entry never re-categorises it', () => {
    renderSheet({ editing: editingEntry({ note: 'train', category: 'Rent' }), expCats: ['Food', 'Rent', 'Transport'] });
    fireEvent.changeText(screen.getByLabelText('Note'), 'train home');
    act(() => jest.advanceTimersByTime(400));
    expect(screen.getByRole('radio', { name: 'Rent' }).props.accessibilityState.selected).toBe(true);
  });
});
