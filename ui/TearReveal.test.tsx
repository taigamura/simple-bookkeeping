/**
 * TearReveal stagger bookkeeping (ADR-0007 S-C). The reveal itself is
 * real-reanimated behaviour, pinned in e2e/list-tear.spec.ts.
 */
import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { settleInitialRead } from '../test-utils/settleMotion';
import { MotionProvider } from '../theme';
import { nextBurstIndex, TearReveal } from './TearReveal';

describe('nextBurstIndex', () => {
  it('counts up within one mount burst and restarts after a pause', () => {
    const t = 1_000_000;
    expect(nextBurstIndex(t)).toBe(0);
    expect(nextBurstIndex(t + 5)).toBe(1);
    expect(nextBurstIndex(t + 30)).toBe(2);
    expect(nextBurstIndex(t + 1000)).toBe(0);
  });
});

describe('TearReveal', () => {
  it('renders its child fully, with no hidden frame, under reduced motion', async () => {
    render(
      <MotionProvider initialPreference="reduced">
        <TearReveal>
          <Text>row</Text>
        </TearReveal>
      </MotionProvider>,
    );
    await settleInitialRead();
    expect(screen.getByText('row')).toBeTruthy();
    expect(screen.getByTestId('tear-window')).not.toHaveStyle({ opacity: 0 });
  });
});
