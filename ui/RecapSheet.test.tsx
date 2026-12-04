/**
 * RecapSheet (R-C): private by default, "Show amounts" adds yen, Share hands
 * the 1080×1920 export to `shareImage`. Layout and pixels are pinned by
 * `e2e/recap.spec.ts`; this covers the behaviour without a browser.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { buildRecap } from '../domain/recap';
import type { Transaction } from '../domain';
import { strings } from '../i18n';
import { ThemeProvider } from '../theme';
import { RecapSheet } from './RecapSheet';
import { receiptModel } from './recapModel';

jest.mock('../platform/shareImage', () => ({ shareImage: jest.fn(async () => true) }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { shareImage } = require('../platform/shareImage') as { shareImage: jest.Mock };

const tx = (category: string, amount: number, day = 1): Transaction => ({
  id: `${category}-${amount}-${day}`,
  timestamp: '2026-06-01T00:00:00.000Z',
  y: 2026,
  m: 5,
  day,
  type: 'expense',
  amount,
  category,
  note: '',
});

const recap = buildRecap(
  [tx('Food', 3800, 1), tx('Cafe', 2000, 2), tx('Transport', 1500, 3), tx('Bills', 1200, 4), tx('Fun', 1000, 5), tx('Gifts', 500, 6)],
  { y: 2026, m: 5 },
);

const renderSheet = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } }}
    >
      <ThemeProvider>
        <RecapSheet recap={recap} symbol="¥" onClose={() => {}} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const allText = () =>
  screen
    .getByTestId('recap-receipt')
    .findAll((n) => typeof n.props.children === 'string' || typeof n.props.children === 'number')
    .map((n) => String(n.props.children))
    .join(' ');

describe('RecapSheet', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('prints percentages only by default', () => {
    renderSheet();
    expect(screen.getByText('JUNE 2026')).toBeTruthy();
    expect(screen.getByText('FOOD')).toBeTruthy();
    expect(screen.getByText(strings.recap.vibeEra('Food'))).toBeTruthy();
    expect(allText()).not.toContain('¥');
  });

  it('adds yen when Show amounts is switched on', () => {
    renderSheet();
    fireEvent(screen.getByLabelText(strings.recap.showAmounts), 'valueChange', true);
    expect(screen.getByText('¥3,800')).toBeTruthy();
    expect(screen.getByText(strings.recap.total)).toBeTruthy();
  });

  it('shares a 1080×1920 PNG named after the month', async () => {
    renderSheet();
    fireEvent.press(screen.getByLabelText(strings.recap.shareImage));
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(shareImage).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'suito-receipt-2026-06.png', width: 1080, height: 1920 }),
    );
  });
});

describe('receiptModel', () => {
  it('folds categories past the top 5 into one muted other line', () => {
    const model = receiptModel(recap, false, '¥');
    expect(model.lines.map((l) => [l.label, l.value])).toEqual([
      ['FOOD', '38%'],
      ['CAFE', '20%'],
      ['TRANSPORT', '15%'],
      ['BILLS', '12%'],
      ['FUN', '10%'],
      [strings.recap.other, '5%'],
    ]);
    expect(model.lines.every((l) => l.amount === undefined)).toBe(true);
    expect(model.total).toBeNull();
    expect(model.stats[0].value).toBe('6/30');
  });
});
