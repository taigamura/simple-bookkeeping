import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { RETURN_TO_TODAY_AFTER_MS, useForegroundAfter, useToday } from './useToday';

describe('useToday', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('refreshes the local date when midnight passes', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 1, 23, 59, 30));
    const { result } = renderHook(() => useToday());
    expect(result.current.getDate()).toBe(1);

    jest.setSystemTime(new Date(2026, 6, 2, 0, 0, 30));
    act(() => jest.advanceTimersByTime(60_000));

    expect(result.current.getDate()).toBe(2);
  });
});

describe('useForegroundAfter (T-C)', () => {
  let listeners: ((s: AppStateStatus) => void)[] = [];
  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      listeners.push(handler as (s: AppStateStatus) => void);
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const emit = (s: AppStateStatus) => act(() => listeners.forEach((l) => l(s)));

  it('defaults to five minutes', () => {
    expect(RETURN_TO_TODAY_AFTER_MS).toBe(300_000);
  });

  it('fires on return after at least the threshold away, timed from the first non-active state', () => {
    let t = 0;
    const onReturn = jest.fn();
    renderHook(() => useForegroundAfter(onReturn, 1_000, () => t));
    emit('inactive');
    t = 400;
    emit('background');
    t = 1_000;
    emit('active');
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it('does nothing under the threshold, and the next absence starts its own clock', () => {
    let t = 0;
    const onReturn = jest.fn();
    renderHook(() => useForegroundAfter(onReturn, 1_000, () => t));
    emit('background');
    t = 999;
    emit('active');
    t = 5_000;
    emit('background');
    t = 5_500;
    emit('active');
    expect(onReturn).not.toHaveBeenCalled();
  });

  it('an active event with no absence never fires', () => {
    const onReturn = jest.fn();
    renderHook(() => useForegroundAfter(onReturn, 0, () => 10));
    emit('active');
    expect(onReturn).not.toHaveBeenCalled();
  });
});
