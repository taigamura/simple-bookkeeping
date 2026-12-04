import React from 'react';
import { act, render } from '@testing-library/react-native';

import { en, ja, strings } from '../i18n';

let mockMotionEnabled = true;
let mockMotionResolved = true;

jest.mock('../theme', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Txt: (props: object) => require('react').createElement(require('react-native').Text, props),
  easings: { standard: jest.fn(), exit: jest.fn(), screen: jest.fn(), tear: jest.fn() },
  metrics: { screenPadX: 20 },
  springs: { snap: {}, dotPop: {} },
  useMotion: () => ({ enabled: mockMotionEnabled, resolved: mockMotionResolved }),
  withAppSequence: jest.fn((...values: unknown[]) => values.at(-1)),
  withAppSpring: jest.fn((value: unknown) => value),
  withAppTiming: jest.fn((value: unknown) => value),
}));
jest.mock('../theme/ThemeProvider', () => ({
  useTheme: () => ({
    colors: {
      bg: '#F2F2F0',
      positive: '#2B33E8',
      deep: '#1E2499',
      brandSecondary: '#1E2499',
    },
    mode: 'light',
  }),
}));

import {
  ASSEMBLY_DURATION,
  EXIT_DURATION,
  LoadingScreen,
  TIMELINE,
} from './LoadingScreen';

const {
  withAppSequence: mockWithAppSequence,
  withAppSpring: mockWithAppSpring,
  withAppTiming: mockWithAppTiming,
} = jest.requireMock('../theme') as {
  withAppSequence: jest.Mock;
  withAppSpring: jest.Mock;
  withAppTiming: jest.Mock;
};

describe('LoadingScreen opening', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockMotionEnabled = true;
    mockMotionResolved = true;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('finishes only after the mark assembles and fades into the ready app', async () => {
    const onFinished = jest.fn();
    render(<LoadingScreen ready onFinished={onFinished} />);

    await act(async () => jest.advanceTimersByTime(ASSEMBLY_DURATION));
    expect(onFinished).not.toHaveBeenCalled();

    await act(async () => jest.advanceTimersByTime(EXIT_DURATION - 1));
    expect(onFinished).not.toHaveBeenCalled();

    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('hands off from the native splash at the same 200pt image size', () => {
    const { getByTestId } = render(
      <LoadingScreen ready={false} onFinished={jest.fn()} />,
    );

    expect(getByTestId('splash-handoff-icon')).toHaveStyle({
      width: 200,
      height: 200,
    });
  });

  it('announces loading in the resolved locale', () => {
    const { getByLabelText } = render(
      <LoadingScreen ready={false} onFinished={jest.fn()} />,
    );

    expect(getByLabelText(strings.a11y.loadingKaji)).toBeTruthy();
    expect(en.a11y.loadingKaji).toBe('Loading Suito');
    expect(ja.a11y.loadingKaji).toBe('Suitoを読み込み中');
  });

  it('shows the complete mark and reveals the app synchronously in Reduced Motion', () => {
    mockMotionEnabled = false;
    const onFinished = jest.fn();
    const { getByTestId } = render(<LoadingScreen ready onFinished={onFinished} />);

    expect(getByTestId('splash-handoff-icon')).toHaveStyle({ opacity: 1 });
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(mockWithAppTiming).not.toHaveBeenCalled();
    expect(mockWithAppSequence).not.toHaveBeenCalled();
    expect(mockWithAppSpring).not.toHaveBeenCalled();
  });

  it('keeps the static handoff and schedules nothing while System motion resolves', () => {
    mockMotionEnabled = false;
    mockMotionResolved = false;
    const onFinished = jest.fn();
    const view = render(<LoadingScreen ready onFinished={onFinished} />);

    expect(view.getByTestId('splash-handoff-icon')).toHaveStyle({ opacity: 1 });
    expect(onFinished).not.toHaveBeenCalled();
    expect(mockWithAppTiming).not.toHaveBeenCalled();
    expect(mockWithAppSequence).not.toHaveBeenCalled();
    expect(mockWithAppSpring).not.toHaveBeenCalled();

    mockMotionResolved = true;
    view.rerender(<LoadingScreen ready onFinished={onFinished} />);
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(mockWithAppTiming).not.toHaveBeenCalled();
  });

  it('holds the completed mark until the real app is ready', async () => {
    const onFinished = jest.fn();
    const view = render(<LoadingScreen ready={false} onFinished={onFinished} />);

    await act(async () => jest.advanceTimersByTime(ASSEMBLY_DURATION + EXIT_DURATION));
    expect(onFinished).not.toHaveBeenCalled();

    view.rerender(<LoadingScreen ready onFinished={onFinished} />);
    await act(async () => jest.advanceTimersByTime(EXIT_DURATION));
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});

/**
 * L-A draw-in (ADR-0007). The splash raster is an opaque picture of the
 * *finished* mark, so nothing may start drawing until it has cleared — a bar
 * that draws underneath a copy of itself can only read as popping in. Then the
 * PRD's cadence (second bar +140, dot +420, wordmark +560) and the 1s budget.
 */
describe('logo draw-in timeline', () => {
  it('starts drawing only once the splash raster has cleared', () => {
    expect(TIMELINE.top.start).toBeGreaterThanOrEqual(TIMELINE.handoffClear);
  });

  it('draws each bar over 420ms, the second 140ms after the first', () => {
    expect(TIMELINE.top.travel).toBe(420);
    expect(TIMELINE.lower.travel).toBe(420);
    expect(TIMELINE.lower.start - TIMELINE.top.start).toBe(140);
  });

  it('pops the dot at +420ms and raises the wordmark at +560ms', () => {
    expect(TIMELINE.dot.start - TIMELINE.top.start).toBe(420);
    expect(TIMELINE.word.start - TIMELINE.top.start).toBe(560);
  });

  it('never holds a ready app behind the overlay for more than 1s', () => {
    expect(ASSEMBLY_DURATION + EXIT_DURATION).toBeLessThanOrEqual(1000);
    expect(TIMELINE.lower.start + TIMELINE.lower.travel).toBeLessThanOrEqual(ASSEMBLY_DURATION);
    expect(TIMELINE.word.start).toBeLessThan(ASSEMBLY_DURATION);
  });

  it('shows the Suito wordmark', () => {
    const { getByTestId } = render(<LoadingScreen ready={false} onFinished={jest.fn()} />);
    expect(getByTestId('logo-wordmark', { includeHiddenElements: true })).toHaveTextContent('Suito');
  });
});
