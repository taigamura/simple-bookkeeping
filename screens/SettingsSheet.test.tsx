/**
 * SettingsSheet fidelity test (design §9–§11): ✕ icon button for close (#59),
 * single-line currency optBox tiles ("¥ JPY"), and the Categories sub-tab as a
 * right-aligned pill group that switches the edited list.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';

import { CURRENCIES } from '../domain';
import { ThemeProvider } from '../theme';
import { SettingsSheet } from './SettingsSheet';

const renderSheet = (over: Partial<React.ComponentProps<typeof SettingsSheet>> = {}) =>
  render(
    <ThemeProvider>
      <SettingsSheet
        currency={CURRENCIES[0]}
        expCats={['Food', 'Rent']}
        incCats={['Salary']}
        onChangeCurrency={() => {}}
        onChangeExpCats={() => {}}
        onChangeIncCats={() => {}}
        activeRepeatCount={0}
        onOpenRepeats={() => {}}
        onOpenBudgets={() => {}}
        onExportData={() => {}}
        onImportData={() => {}}
        onBackupData={() => {}}
        onRestoreData={() => {}}
        hasCorruptStash={false}
        onExportCorruptStash={() => {}}
        onDeleteAllData={() => {}}
        onClose={() => {}}
        {...over}
      />
    </ThemeProvider>,
  );

describe('SettingsSheet', () => {
  it('closes via an ✕ icon button (#59)', () => {
    const onClose = jest.fn();
    renderSheet({ onClose });
    const closeButton = screen.getByLabelText('Close');
    fireEvent.press(closeButton);
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByLabelText('Done')).toBeNull();
  });

  it('renders single-line currency tiles as "symbol code"', () => {
    renderSheet();
    expect(screen.getByText('¥ JPY')).toBeTruthy();
  });

  it('renders all appearance choices and persists a dark-mode selection', () => {
    renderSheet();

    expect(screen.getByText('Appearance')).toBeTruthy();
    expect(screen.getAllByLabelText('System').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('Light').length).toBeGreaterThan(0);
    const dark = screen.getAllByLabelText('Dark')[0];
    fireEvent.press(dark);

    expect(dark.props.accessibilityState.selected).toBe(true);
  });

  it('switches the edited category list when the Income sub-tab pill is tapped', () => {
    renderSheet();
    expect(screen.getByText('Food')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Income'));
    expect(screen.getByText('Salary')).toBeTruthy();
    expect(screen.queryByText('Food')).toBeNull();
  });

  it('renders a Budgets drill-in row that fires its callback (#49)', () => {
    const onOpenBudgets = jest.fn();
    renderSheet({ onOpenBudgets });
    fireEvent.press(screen.getByLabelText('Budgets'));
    expect(onOpenBudgets).toHaveBeenCalled();
  });

  it('always renders a Repeats drill-in row with its active segment count', () => {
    const onOpenRepeats = jest.fn();
    renderSheet({ activeRepeatCount: 2, onOpenRepeats });

    expect(screen.getByText('2 active')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Repeats'));
    expect(onOpenRepeats).toHaveBeenCalled();
  });

  it('renders an "Import data" action that fires its callback', () => {
    const onImportData = jest.fn();
    renderSheet({ onImportData });
    fireEvent.press(screen.getByLabelText('Import data'));
    expect(onImportData).toHaveBeenCalled();
  });

  it('renders a "Load sample data" action that fires its callback', () => {
    const onLoadSampleData = jest.fn();
    renderSheet({ onLoadSampleData });
    fireEvent.press(screen.getByLabelText('Load sample data'));
    expect(onLoadSampleData).toHaveBeenCalled();
  });

  it('no longer offers the raw-storage "Recover data" export', () => {
    renderSheet();
    expect(screen.queryByText('Recover data (export raw storage)')).toBeNull();
  });

  it('renders an "Export data" action that fires its callback', () => {
    const onExportData = jest.fn();
    renderSheet({ onExportData });
    fireEvent.press(screen.getByLabelText('Export data'));
    expect(onExportData).toHaveBeenCalled();
  });

  it('renders no Premium/Remove-ads toggle (stripped for v1, #23)', () => {
    renderSheet();
    expect(screen.queryByLabelText('Remove ads')).toBeNull();
    expect(screen.queryByText('Data & Premium')).toBeNull();
  });

  it('hides "Export unreadable backup" when no corrupt stash exists', () => {
    renderSheet({ hasCorruptStash: false });
    expect(screen.queryByLabelText('Export unreadable backup')).toBeNull();
  });

  it('renders "Export unreadable backup" and fires its callback when a stash exists (#28)', () => {
    const onExportCorruptStash = jest.fn();
    renderSheet({ hasCorruptStash: true, onExportCorruptStash });
    fireEvent.press(screen.getByLabelText('Export unreadable backup'));
    expect(onExportCorruptStash).toHaveBeenCalled();
  });

  it('scrolls its rows through a custom ScrollContainer when one is supplied (#44)', () => {
    const ScrollContainer = jest.fn(({ children }) => <>{children}</>);
    renderSheet({ ScrollContainer });
    expect(ScrollContainer).toHaveBeenCalled();
    expect(screen.getByText('Food')).toBeTruthy();
  });

  it('renders a "Delete all data" action that fires its callback (#67)', () => {
    const onDeleteAllData = jest.fn();
    renderSheet({ onDeleteAllData });
    const deleteAll = screen.getByLabelText('Delete all data');
    expect(deleteAll.props.accessibilityHint).toContain('entries, repeating series, and budgets');
    fireEvent.press(deleteAll);
    expect(onDeleteAllData).toHaveBeenCalled();
  });

  it('labels the category input and disabled Add button for accessibility (#76)', () => {
    renderSheet();
    expect(screen.getByLabelText('Category name').props.accessibilityValue.text).toBe('None');
    expect(screen.getByLabelText('Add category').props.accessibilityState.disabled).toBe(true);
  });

  it('describes currency as symbol-only, not conversion (#76)', () => {
    renderSheet();
    expect(screen.getByLabelText('JPY ¥').props.accessibilityHint).toContain('symbol only');
  });

  describe('Ads section (ADR-0009)', () => {
    const removeAds = (over = {}) => ({
      owned: false,
      price: '¥300' as string | null,
      busy: false,
      onBuy: jest.fn(),
      onRestore: jest.fn(),
      ...over,
    });

    it('is absent without removeAds props', () => {
      renderSheet();
      expect(screen.queryByTestId('settings-ads')).toBeNull();
    });

    it('shows Remove ads with the store price and Restore purchases', () => {
      const ads = removeAds();
      renderSheet({ removeAds: ads });
      expect(screen.getByTestId('settings-remove-ads-price')).toHaveTextContent('¥300');
      fireEvent.press(screen.getByLabelText('Remove ads, ¥300'));
      expect(ads.onBuy).toHaveBeenCalled();
      fireEvent.press(screen.getByLabelText('Restore purchases'));
      expect(ads.onRestore).toHaveBeenCalled();
    });

    it('shows a placeholder until StoreKit answers with a price', () => {
      renderSheet({ removeAds: removeAds({ price: null }) });
      expect(screen.getByTestId('settings-remove-ads-price')).toHaveTextContent('…');
      expect(screen.getByLabelText('Remove ads')).toBeTruthy();
    });

    it('owned: a thank-you line replaces the buy row; Restore stays', () => {
      renderSheet({ removeAds: removeAds({ owned: true }) });
      expect(screen.queryByTestId('settings-remove-ads')).toBeNull();
      expect(screen.getByTestId('settings-ads-owned')).toBeTruthy();
      expect(screen.getByLabelText('Restore purchases')).toBeTruthy();
    });
  });
});
