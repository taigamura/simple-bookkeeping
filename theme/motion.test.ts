import {
  durations,
  sinkDepth,
  springs,
  staggerTear,
  tearDelay,
  withAppDelay,
  withAppSequence,
  withAppSpring,
  withAppTiming,
} from './motion';

describe('motion animation wrappers', () => {
  it('compiles withAppSpring as a worklet so animation callbacks can call it on the UI runtime', () => {
    expect(
      (withAppSpring as typeof withAppSpring & { __workletHash?: number }).__workletHash,
    ).toEqual(expect.any(Number));
  });

  it.each([
    ['withAppTiming', withAppTiming],
    ['withAppSequence', withAppSequence],
    ['withAppDelay', withAppDelay],
  ])('compiles %s as a worklet too (callable from UI-thread callbacks)', (_name, fn) => {
    expect((fn as unknown as { __workletHash?: number }).__workletHash).toEqual(expect.any(Number));
  });
});

describe('ADR-0007 pop tokens', () => {
  it('sinks in stiff and critically damped, springs out with rebound', () => {
    expect(springs.sinkIn).toMatchObject({ damping: 18, stiffness: 520 });
    expect(springs.sinkOut).toMatchObject({ damping: 9, stiffness: 260 });
    expect(springs.bump).toMatchObject({ damping: 9, stiffness: 260 });
    expect(springs.dotPop).toMatchObject({ damping: 10, stiffness: 260, mass: 0.7 });
  });

  it('rests keys 4pt and primary buttons 5pt above their hard shadow', () => {
    expect(sinkDepth).toEqual({ key: 4, primary: 5 });
  });

  it('tears rows in over 380ms, 45ms apart, capped at 6', () => {
    expect(durations.tear).toBe(380);
    expect(staggerTear).toEqual({ step: 45, max: 6 });
    expect(tearDelay(0)).toBe(0);
    expect(tearDelay(2)).toBe(90);
    expect(tearDelay(6)).toBe(270);
    expect(tearDelay(40)).toBe(270);
  });

  it('rolls the saved total over 600ms and floats the delta for 1s', () => {
    expect(durations.roll).toBe(600);
    expect(durations.float).toBe(1000);
  });
});
