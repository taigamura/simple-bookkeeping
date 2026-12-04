/**
 * PressScale `sink` variant (ADR-0007 P-C): the element rests on a hard (0
 * blur) offset shadow — 4pt `card3` for keys, 5pt `brandSecondary` for primary
 * buttons — with motion on and under reduced motion alike. The translate into
 * the shadow is real-reanimated behaviour, pinned in e2e/press-sink.spec.ts.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { settleInitialRead } from '../test-utils/settleMotion';
import { MotionProvider, ThemeProvider, palettes } from '../theme';
import { PressScale, type PressScaleProps } from './PressScale';

const light = palettes.light;

const renderButton = async (
  props: Partial<PressScaleProps>,
  preference: 'full' | 'reduced' = 'full',
) => {
  render(
    <MotionProvider initialPreference={preference}>
      <ThemeProvider>
        <PressScale testID="btn" onPress={() => {}} {...props}>
          <Text>Go</Text>
        </PressScale>
      </ThemeProvider>
    </MotionProvider>,
  );
  await settleInitialRead();
};

type Shadow = { offsetX: number; offsetY: number; blurRadius: number; color: string };
const shadowOf = () =>
  (StyleSheet.flatten(screen.getByTestId('btn').props.style) as { boxShadow?: Shadow[] }).boxShadow;

describe('PressScale sink', () => {
  it('rests a key on a 4pt hard card3 shadow', async () => {
    await renderButton({ sink: 'key' });
    expect(shadowOf()).toEqual([
      expect.objectContaining({ offsetX: 0, offsetY: 4, blurRadius: 0, color: light.card3 }),
    ]);
  });

  it('rests a primary button on a 5pt hard brandSecondary shadow', async () => {
    await renderButton({ sink: 'primary' });
    expect(shadowOf()).toEqual([
      expect.objectContaining({ offsetY: 5, blurRadius: 0, color: light.brandSecondary }),
    ]);
  });

  it('keeps the resting shadow under reduced motion', async () => {
    await renderButton({ sink: 'key' }, 'reduced');
    expect(shadowOf()).toEqual([expect.objectContaining({ offsetY: 4, blurRadius: 0 })]);
  });

  it('keeps a function style working alongside the shadow under reduced motion', async () => {
    await renderButton(
      { sink: 'key', style: ({ pressed }) => ({ backgroundColor: pressed ? 'red' : 'blue' }) },
      'reduced',
    );
    const flat = StyleSheet.flatten(screen.getByTestId('btn').props.style);
    expect(flat.backgroundColor).toBe('blue');
    expect(shadowOf()).toEqual([expect.objectContaining({ offsetY: 4 })]);
  });

  it('adds no shadow to the plain scale press', async () => {
    await renderButton({});
    expect(shadowOf()).toBeUndefined();
  });
});
