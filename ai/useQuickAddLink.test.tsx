import { act, renderHook } from '@testing-library/react-native';
import { AppState as RNAppState, type AppStateStatus, Linking } from 'react-native';

import { isQuickAddUrl, resetQuickAddLinkForTests, useQuickAddLink } from './useQuickAddLink';

let urlListener: ((e: { url: string }) => void) | null = null;
let appStateListener: ((s: AppStateStatus) => void) | null = null;
let removed = 0;

function mockLinking(initial: string | null) {
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(initial);
  jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, listener) => {
    urlListener = listener as (e: { url: string }) => void;
    return {
      remove: () => {
        removed += 1;
        urlListener = null;
      },
    } as never;
  });
  jest.spyOn(RNAppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (s: AppStateStatus) => void;
    return {
      remove: () => {
        removed += 1;
        appStateListener = null;
      },
    } as never;
  });
}

/** A fake App Group request queue: `request()` = the control ran. */
function fakeBridge() {
  let pending = false;
  const bridge = {
    consumeQuickAdd: jest.fn(async () => {
      const was = pending;
      pending = false;
      return was;
    }),
  };
  return { bridge, request: () => (pending = true), isPending: () => pending };
}

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await act(async () => { await Promise.resolve(); });
};

let clock = 1_000_000;

beforeEach(() => {
  resetQuickAddLinkForTests();
  urlListener = null;
  appStateListener = null;
  removed = 0;
  clock += 10_000;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
});

afterEach(() => jest.restoreAllMocks());

describe('isQuickAddUrl', () => {
  it.each(['suito://new', 'suito:///new', 'suito://new/', 'suito://new?source=control', 'SUITO://NEW'])(
    'accepts %s',
    (url) => expect(isQuickAddUrl(url)).toBe(true),
  );

  it.each([null, undefined, '', 'suito://', 'suito://newer', 'suito://settings', 'https://suito.app/new', 'kaji://new'])(
    'rejects %s',
    (url) => expect(isQuickAddUrl(url)).toBe(false),
  );
});

describe('useQuickAddLink', () => {
  it('opens on a cold-start link, once per process', async () => {
    mockLinking('suito://new');
    const { bridge } = fakeBridge();
    const onQuickAdd = jest.fn();
    const first = renderHook(() => useQuickAddLink(onQuickAdd, true, bridge));
    await flush();
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
    first.unmount();
    clock += 10_000;
    renderHook(() => useQuickAddLink(onQuickAdd, true, bridge));
    await flush();
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
  });

  it('ignores other cold-start links', async () => {
    mockLinking('suito://settings');
    const onQuickAdd = jest.fn();
    renderHook(() => useQuickAddLink(onQuickAdd, true, fakeBridge().bridge));
    await flush();
    expect(onQuickAdd).not.toHaveBeenCalled();
  });

  it('opens on a link that arrives while running, using the latest callback, and drops the request', async () => {
    mockLinking(null);
    const { bridge, request, isPending } = fakeBridge();
    const a = jest.fn();
    const b = jest.fn();
    const view = renderHook(({ cb }: { cb: () => void }) => useQuickAddLink(cb, true, bridge), { initialProps: { cb: a } });
    await flush();
    view.rerender({ cb: b });
    request();
    act(() => urlListener?.({ url: 'suito://new' }));
    act(() => urlListener?.({ url: 'suito://other' }));
    await flush();
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
    expect(isPending()).toBe(false);
  });

  it('opens on a control request found at mount (cold start without the URL)', async () => {
    mockLinking(null);
    const { bridge, request } = fakeBridge();
    request();
    const onQuickAdd = jest.fn();
    renderHook(() => useQuickAddLink(onQuickAdd, true, bridge));
    await flush();
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
  });

  it('opens on a control request found when returning to the foreground', async () => {
    mockLinking(null);
    const { bridge, request } = fakeBridge();
    const onQuickAdd = jest.fn();
    renderHook(() => useQuickAddLink(onQuickAdd, true, bridge));
    await flush();
    act(() => appStateListener?.('active'));
    await flush();
    expect(onQuickAdd).not.toHaveBeenCalled();
    request();
    act(() => appStateListener?.('active'));
    await flush();
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
  });

  it('opens once when the URL and the request arrive together', async () => {
    mockLinking('suito://new');
    const { bridge, request } = fakeBridge();
    request();
    const onQuickAdd = jest.fn();
    renderHook(() => useQuickAddLink(onQuickAdd, true, bridge));
    await flush();
    act(() => urlListener?.({ url: 'suito://new' }));
    await flush();
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
    clock += 2000;
    act(() => urlListener?.({ url: 'suito://new' }));
    expect(onQuickAdd).toHaveBeenCalledTimes(2);
  });

  it('does nothing while disabled and unsubscribes on unmount', async () => {
    mockLinking('suito://new');
    const { bridge } = fakeBridge();
    const onQuickAdd = jest.fn();
    const view = renderHook(({ on }: { on: boolean }) => useQuickAddLink(onQuickAdd, on, bridge), { initialProps: { on: false } });
    await flush();
    expect(onQuickAdd).not.toHaveBeenCalled();
    expect(urlListener).toBeNull();
    expect(bridge.consumeQuickAdd).not.toHaveBeenCalled();
    view.rerender({ on: true });
    await flush();
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(removed).toBe(2);
  });
});
