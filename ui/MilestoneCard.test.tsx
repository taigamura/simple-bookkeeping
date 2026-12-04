jest.mock('../platform/haptics', () => ({ milestoneReached: jest.fn() }));

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '../i18n';
import { milestoneReached } from '../platform/haptics';
import { MotionProvider, ThemeProvider } from '../theme';
import { AUTO_DISMISS_MS, CONFETTI_COUNT, MilestoneCard } from './MilestoneCard';

function renderCard(preference: 'full' | 'reduced', onDismiss = jest.fn()) {
  render(
    <MotionProvider initialPreference={preference}>
      <ThemeProvider>
        <MilestoneCard
          milestone={{ kind: 'streak', key: 'streak:2026-11-28', days: 7 }}
          symbol="¥"
          onDismiss={onDismiss}
        />
      </ThemeProvider>
    </MotionProvider>,
  );
  fireEvent(screen.getByTestId('milestone-overlay'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
  });
  return onDismiss;
}

describe('MilestoneCard', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('full motion: ~44 confetti pieces and a heavy haptic at the bounce peak', () => {
    renderCard('full');
    expect(screen.getAllByTestId('confetti-piece')).toHaveLength(CONFETTI_COUNT);
    expect(CONFETTI_COUNT).toBe(44);
    expect(screen.getByText(strings.moments.streakTitle(7))).toBeTruthy();
    expect(milestoneReached).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(240));
    expect(milestoneReached).toHaveBeenCalledTimes(1);
  });

  it('reduced motion: no confetti', () => {
    renderCard('reduced');
    expect(screen.queryAllByTestId('confetti-piece')).toHaveLength(0);
    expect(screen.getByTestId('milestone-card')).toBeTruthy();
  });

  it('dismisses itself after 4 s, or on tap', () => {
    const auto = renderCard('reduced');
    act(() => jest.advanceTimersByTime(AUTO_DISMISS_MS + 500));
    expect(auto).toHaveBeenCalledTimes(1);
  });

  it('tap dismisses', () => {
    const tap = renderCard('full');
    fireEvent.press(screen.getByLabelText(`${strings.moments.milestoneA11y}: ${strings.moments.streakTitle(7)}`));
    act(() => jest.advanceTimersByTime(500));
    expect(tap).toHaveBeenCalledTimes(1);
  });
});
