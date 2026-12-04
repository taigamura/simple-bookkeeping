/**
 * Store round-trip + resilience tests (Foundation #2 + slice #3 criteria:
 * "saving then reloading state returns the persisted `theme`" and a round-trip
 * for `entries`).
 *
 * Most cases drive the store through an in-memory `Persistence` — the store's
 * swap seam — so they assert the envelope/merge/degradation logic without any
 * native dependency. One case drives the *default* store, which talks to real
 * AsyncStorage (mocked in jest.setup.js), to prove that wiring round-trips too.
 */
import { createStore } from './store';
import { createMemoryPersistence } from './persistence';
import { DEFAULT_STATE, SCHEMA_VERSION, type AppState } from './schema';
import {
  saveLedgerItem,
  type EntryDraft,
  type RecurrenceRule,
  type Transaction,
} from '../domain';

/** A full AppState with the given overrides, so tests state only what matters. */
const stateWith = (over: Partial<AppState> = {}): AppState => ({
  ...DEFAULT_STATE,
  ...over,
});

const sampleEntry: Transaction = {
  id: 'e1',
  y: 2026,
  m: 6,
  day: 2,
  timestamp: '2026-07-02T03:04:05.000Z',
  type: 'expense',
  amount: 850,
  category: 'Food',
  note: 'Food',
  repeat: 'never',
};

describe('createStore', () => {
  it('round-trips saved state: save then load returns the persisted theme', async () => {
    const store = createStore(createMemoryPersistence());

    await store.save(stateWith({ theme: 'light' }));

    expect((await store.load()).theme).toBe('light');
  });

  it('backfills timestamps on legacy entries and recurrence rules', async () => {
    const legacyEntry = Object.fromEntries(
      Object.entries(sampleEntry).filter(([key]) => key !== 'timestamp'),
    );
    const ledger = saveLedgerItem(
      { entries: [], recurrenceRules: [] },
      {
        type: 'expense',
        amountStr: '850',
        category: 'Food',
        y: 2026,
        m: 6,
        day: 2,
        repeat: 'monthly',
      },
      'off',
    );
    const legacyRule = Object.fromEntries(
      Object.entries(ledger.recurrenceRules[0]).filter(([key]) => key !== 'timestamp'),
    );
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: stateWith({
        entries: [legacyEntry as Transaction],
        recurrenceRules: [legacyRule as RecurrenceRule],
      }),
    });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded.entries[0].timestamp).toBe('2026-07-02T12:00:00.000Z');
    expect(loaded.entries[0].timestampInferred).toBe(true);
    expect(loaded.recurrenceRules[0].timestamp).toBe('2026-07-02T12:00:00.000Z');
    expect(loaded.recurrenceRules[0].timestampInferred).toBe(true);
  });

  it('round-trips the ledger: saved entries survive a reload', async () => {
    const store = createStore(createMemoryPersistence());

    await store.save(stateWith({ entries: [sampleEntry] }));

    expect((await store.load()).entries).toEqual([sampleEntry]);
  });

  it('round-trips persisted infinite recurrence rules', async () => {
    const draft: EntryDraft = {
      type: 'expense',
      amountStr: '850',
      category: 'Food',
      note: 'Lunch',
      y: 2027,
      m: 0,
      day: 31,
      repeat: 'monthly',
    };
    const ledger = saveLedgerItem({ entries: [], recurrenceRules: [] }, draft, 'after');
    const store = createStore(createMemoryPersistence());

    await store.save(stateWith(ledger));

    expect((await store.load()).recurrenceRules).toEqual(ledger.recurrenceRules);
  });

  it('rejects recurrence rules with impossible persisted exception dates', async () => {
    const draft: EntryDraft = {
      type: 'expense',
      amountStr: '850',
      category: 'Food',
      note: 'Lunch',
      y: 2027,
      m: 0,
      day: 31,
      repeat: 'monthly',
    };
    const ledger = saveLedgerItem({ entries: [], recurrenceRules: [] }, draft, 'after');
    const invalidState = stateWith({
      ...ledger,
      recurrenceRules: [{ ...ledger.recurrenceRules[0], exceptions: ['2027-99-99'] }],
    });
    const blob = JSON.stringify({ version: SCHEMA_VERSION, state: invalidState });
    const store = createStore(createMemoryPersistence(blob));

    expect(await store.load()).toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(true);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('migrates legacy materialized repeats to one-time history without inventing series', async () => {
    const { recurrenceRules: _recurrenceRules, ...legacyState } = stateWith({
      entries: [{ ...sampleEntry, repeat: 'daily' }],
    });
    const store = createStore(
      createMemoryPersistence(JSON.stringify({ version: SCHEMA_VERSION, state: legacyState })),
    );

    const loaded = await store.load();

    expect(loaded.entries).toEqual([{ ...sampleEntry, repeat: 'never' }]);
    expect(loaded.recurrenceRules).toEqual([]);
  });

  it('round-trips budgets (#49): saved category budgets survive a reload', async () => {
    const store = createStore(createMemoryPersistence());

    await store.save(stateWith({ budgets: { Food: 30000, Rent: 80000 } }));

    expect((await store.load()).budgets).toEqual({ Food: 30000, Rent: 80000 });
  });

  it('defaults budgets to empty when loading a pre-#49 blob without the field', async () => {
    // A same-version blob persisted before the budgets field existed: the
    // merge-by-known-keys load must fill it from defaults, no version bump.
    const { budgets: _budgets, ...legacyState } = stateWith({ theme: 'light' });
    const blob = JSON.stringify({ version: SCHEMA_VERSION, state: legacyState });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded.budgets).toEqual({});
    expect(loaded.theme).toBe('light');
  });

  it('loads valid older envelopes without additive fields and preserves ledger data', async () => {
    const {
      currency: _currency,
      budgets: _budgets,
      budgetMode: _budgetMode,
      totalBudget: _totalBudget,
      calendarView: _calendarView,
      motion: _motion,
      summaryGranularity: _summaryGranularity,
      ...legacyState
    } = stateWith({ entries: [sampleEntry], theme: 'light' });
    const blob = JSON.stringify({ version: SCHEMA_VERSION, state: legacyState });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded.entries).toEqual([sampleEntry]);
    expect(loaded.theme).toBe('light');
    expect(loaded.currency).toEqual(DEFAULT_STATE.currency);
    expect(loaded.budgets).toEqual({});
    expect(loaded.budgetMode).toBe('category');
    expect(loaded.totalBudget).toBe(0);
    // Blobs written before the calendar view toggle shipped get the dot default.
    expect(loaded.calendarView).toBe('dots');
    // Likewise for motion: pre-ADR-0003 blobs follow the OS reduce-motion flag.
    expect(loaded.motion).toBe('system');
    // Blobs written before the Summary granularity toggle shipped open monthly.
    expect(loaded.summaryGranularity).toBe('monthly');
  });

  it('1.2.0 moments: older blobs load with the default; values round-trip; junk is repaired, never rejected', async () => {
    const { moments: _moments, ...legacyState } = stateWith({ entries: [sampleEntry] });
    const legacy = createStore(
      createMemoryPersistence(JSON.stringify({ version: SCHEMA_VERSION, state: legacyState })),
    );
    const loaded = await legacy.load();
    expect(loaded.moments).toEqual({ switchSheetSeen: false, seen: [], lastOpenMonth: null });
    expect(loaded.entries).toEqual([sampleEntry]);

    const moments = { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: '2026-12' };
    const roundTrip = createStore(createMemoryPersistence());
    await roundTrip.save(stateWith({ moments }));
    expect((await roundTrip.load()).moments).toEqual(moments);

    const junk = createStore(
      createMemoryPersistence(
        JSON.stringify({
          version: SCHEMA_VERSION,
          state: { ...stateWith({ entries: [sampleEntry] }), moments: { seen: 'nope', switchSheetSeen: 1 } },
        }),
      ),
    );
    const repaired = await junk.load();
    expect(repaired.entries).toEqual([sampleEntry]);
    expect(repaired.moments).toEqual({ switchSheetSeen: false, seen: [], lastOpenMonth: null });
    expect(junk.wasLastLoadCorrupt()).toBe(false);
  });

  it('round-trips a chosen summary granularity', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: stateWith({ summaryGranularity: 'annual' }),
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toMatchObject({ summaryGranularity: 'annual' });
  });

  it('stashes an unrecognised summary granularity before using defaults', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), summaryGranularity: 'quarterly' },
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('round-trips a chosen motion preference', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: stateWith({ motion: 'reduced' }),
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toMatchObject({ motion: 'reduced' });
  });

  it('stashes an unrecognised motion preference before using defaults', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), motion: 'subtle' },
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('round-trips a chosen calendar view', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: stateWith({ calendarView: 'numbers' }),
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toMatchObject({ calendarView: 'numbers' });
  });

  it('stashes an unrecognised calendar view before using defaults', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), calendarView: 'bars' },
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('ignores a legacy premium field when loading older persisted state (#77)', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: {
        ...stateWith({ entries: [sampleEntry], theme: 'light' }),
        premium: true,
      },
    });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded).toEqual(stateWith({ entries: [sampleEntry], theme: 'light' }));
    expect(loaded).not.toHaveProperty('premium');
    expect(store.wasLastLoadCorrupt()).toBe(false);
  });

  it('ignores removed Lock and Open-to fields in persisted state', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: {
        ...stateWith({ entries: [sampleEntry] }),
        lockEnabled: true,
        openTo: 'entry',
      },
    });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded.entries).toEqual([sampleEntry]);
    expect(loaded).not.toHaveProperty('lockEnabled');
    expect(loaded).not.toHaveProperty('openTo');
    expect(store.wasLastLoadCorrupt()).toBe(false);
  });

  it('round-trips through the default AsyncStorage-backed store', async () => {
    // No persistence arg → default asyncStoragePersistence (AsyncStorage mock).
    const store = createStore();

    await store.save(stateWith({ theme: 'light', entries: [sampleEntry] }));

    const loaded = await store.load();
    expect(loaded.theme).toBe('light');
    expect(loaded.entries).toEqual([sampleEntry]);
  });

  it('returns defaults (empty ledger, seeded categories) when nothing persisted', async () => {
    const store = createStore(createMemoryPersistence(null));

    const loaded = await store.load();
    expect(loaded).toEqual(DEFAULT_STATE);
    expect(loaded.entries).toEqual([]);
    expect(loaded.expCats.length).toBeGreaterThan(0);
  });

  it('degrades to defaults on corrupt JSON instead of throwing', async () => {
    const store = createStore(createMemoryPersistence('{not valid json'));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
  });

  it('degrades to defaults when the schema version does not match', async () => {
    const stale = JSON.stringify({
      version: SCHEMA_VERSION + 1,
      state: stateWith({ theme: 'light' }),
    });
    const store = createStore(createMemoryPersistence(stale));

    expect(await store.load()).toEqual(DEFAULT_STATE);
  });

  it('stashes blobs missing core fields instead of silently filling ledger defaults', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { theme: 'light', bogus: 42 },
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(true);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('drops unknown top-level and nested transaction fields from otherwise valid state', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: {
        ...stateWith({ entries: [{ ...sampleEntry, unexpectedNested: true } as Transaction] }),
        bogus: 42,
      },
    });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded).toEqual(stateWith({ entries: [sampleEntry] }));
    expect(loaded).not.toHaveProperty('bogus');
    expect(loaded.entries[0]).not.toHaveProperty('unexpectedNested');
  });

  it('stashes syntactically valid but structurally invalid state before using defaults', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), entries: [{ ...sampleEntry, m: 12 }] },
    });
    const store = createStore(createMemoryPersistence(blob));

    const loaded = await store.load();

    expect(loaded).toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(true);
    expect(store.lastLoadIssue()).toBe('corrupt');
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('stashes transactions whose day is outside their persisted month', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), entries: [{ ...sampleEntry, y: 2026, m: 1, day: 31 }] },
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('stashes structurally invalid top-level fields before using defaults', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), totalBudget: 'not a number' },
    });
    const store = createStore(createMemoryPersistence(blob));

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(await store.readCorruptStash()).toBe(blob);
  });

  it('writes a versioned envelope, not the bare state', async () => {
    let written: string | null = null;
    const store = createStore({
      read: async () => written,
      write: async (value) => {
        written = value;
      },
      readCorruptStash: async () => null,
      writeCorruptStash: async () => {},
    });

    const state = stateWith({ theme: 'dark' });
    await store.save(state);

    expect(JSON.parse(written!)).toEqual({ version: SCHEMA_VERSION, state });
  });

  it('serializes whole-state saves so an earlier delayed write cannot overwrite a newer state', async () => {
    let durable: string | null = null;
    const pending: { value: string; resolve: () => void }[] = [];
    const store = createStore({
      read: async () => durable,
      write: (value) =>
        new Promise<void>((resolve) => {
          pending.push({
            value,
            resolve: () => {
              durable = value;
              resolve();
            },
          });
        }),
      readCorruptStash: async () => null,
      writeCorruptStash: async () => {},
    });

    const first = store.save(stateWith({ theme: 'light' }));
    const second = store.save(stateWith({ theme: 'dark' }));

    await Promise.resolve();
    expect(pending).toHaveLength(1);
    expect(JSON.parse(pending[0].value).state.theme).toBe('light');

    pending[0].resolve();
    await first;
    await Promise.resolve();

    expect(pending).toHaveLength(2);
    expect(JSON.parse(pending[1].value).state.theme).toBe('dark');

    pending[1].resolve();
    await second;
    expect(JSON.parse(durable!).state.theme).toBe('dark');
  });
});

describe('createStore — corrupt-load safety net (#28)', () => {
  it('stashes a byte-identical copy of a garbled blob before degrading to defaults', async () => {
    const garbled = '{not valid json';
    const store = createStore(createMemoryPersistence(garbled));

    const loaded = await store.load();

    expect(loaded).toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(true);
    expect(await store.hasCorruptStash()).toBe(true);
    expect(await store.readCorruptStash()).toBe(garbled);
  });

  it('stashes a byte-identical copy of a version-mismatched blob before degrading to defaults', async () => {
    const stale = JSON.stringify({
      version: SCHEMA_VERSION + 1,
      state: stateWith({ theme: 'light' }),
    });
    const store = createStore(createMemoryPersistence(stale));

    const loaded = await store.load();

    expect(loaded).toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(true);
    expect(await store.readCorruptStash()).toBe(stale);
  });

  it('leaves no stash after a healthy load', async () => {
    const blob = JSON.stringify({ version: SCHEMA_VERSION, state: stateWith({ theme: 'light' }) });
    const store = createStore(createMemoryPersistence(blob));

    await store.load();

    expect(store.wasLastLoadCorrupt()).toBe(false);
    expect(await store.hasCorruptStash()).toBe(false);
    expect(await store.readCorruptStash()).toBeNull();
  });

  it('leaves no stash when nothing was persisted (first launch, not a corrupt load)', async () => {
    const store = createStore(createMemoryPersistence(null));

    await store.load();

    expect(store.wasLastLoadCorrupt()).toBe(false);
    expect(await store.hasCorruptStash()).toBe(false);
  });

  it('never overwrites an existing stash on a subsequent save', async () => {
    const garbled = '{not valid json';
    const store = createStore(createMemoryPersistence(garbled));

    await store.load();
    await store.save(stateWith({ theme: 'light' }));
    await store.save(stateWith({ theme: 'dark' }));

    expect(await store.readCorruptStash()).toBe(garbled);
  });

  it('a later healthy boot no longer reports the notice, even though the stash persists', async () => {
    // Boot 1: corrupt load stashes the blob and reports it via wasLastLoadCorrupt().
    const persistence = createMemoryPersistence('{not valid json');
    const firstBoot = createStore(persistence);
    await firstBoot.load();
    expect(firstBoot.wasLastLoadCorrupt()).toBe(true);

    // The app saves the recovered (default) state, overwriting the primary key
    // with a valid blob — simulating normal use after the corrupt boot.
    await firstBoot.save(DEFAULT_STATE);

    // Boot 2 (a fresh Store instance, as on a real app relaunch): the primary
    // blob is now healthy, so no new notice — but the stash from boot 1 is
    // untouched, so recovery is still offered.
    const secondBoot = createStore(persistence);
    await secondBoot.load();

    expect(secondBoot.wasLastLoadCorrupt()).toBe(false);
    expect(await secondBoot.hasCorruptStash()).toBe(true);
  });

  it('reports a read failure without crashing or claiming a corrupt stash', async () => {
    const store = createStore({
      read: async () => {
        throw new Error('storage unavailable');
      },
      write: async () => {},
      readCorruptStash: async () => null,
      writeCorruptStash: async () => {},
    });

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(false);
    expect(store.lastLoadIssue()).toBe('read-failed');
  });

  it('reports when an invalid blob cannot be stashed for recovery', async () => {
    const blob = JSON.stringify({
      version: SCHEMA_VERSION,
      state: { ...stateWith(), entries: [{ ...sampleEntry, amount: '850' }] },
    });
    const store = createStore({
      read: async () => blob,
      write: async () => {},
      readCorruptStash: async () => null,
      writeCorruptStash: async () => {
        throw new Error('stash unavailable');
      },
    });

    await expect(store.load()).resolves.toEqual(DEFAULT_STATE);
    expect(store.wasLastLoadCorrupt()).toBe(false);
    expect(store.lastLoadIssue()).toBe('recovery-failed');
  });

  describe('dumpStorage (recovery export)', () => {
    it('returns pretty JSON of every stored key/value', async () => {
      const blob = JSON.stringify({ version: SCHEMA_VERSION, state: stateWith() });
      const persistence = createMemoryPersistence(blob);
      await persistence.writeCorruptStash('{stashed}');
      const store = createStore(persistence);

      const dump = JSON.parse(await store.dumpStorage());
      expect(dump['kaji:state:v1']).toBe(blob);
      expect(dump['kaji:state:v1:corrupt-stash']).toBe('{stashed}');
    });

    it('surfaces a ledger left behind under a superseded key even when load() is empty', async () => {
      // Mirrors the real incident: this build reads an empty primary key while
      // the original ledger still sits under a key a prior build moved on from.
      const legacyLedger = JSON.stringify({
        version: SCHEMA_VERSION,
        state: { ...stateWith(), entries: [sampleEntry] },
      });
      const store = createStore({
        read: async () => JSON.stringify({ version: SCHEMA_VERSION, state: stateWith() }),
        write: async () => {},
        readCorruptStash: async () => null,
        writeCorruptStash: async () => {},
        dumpAll: async () => [
          ['kaji:state:v2:ios-reset-20260813', JSON.stringify({ version: SCHEMA_VERSION, state: stateWith() })],
          ['kaji:state:v1', legacyLedger],
        ],
      });

      await expect(store.load()).resolves.toMatchObject({ entries: [] });
      const dump = JSON.parse(await store.dumpStorage());
      expect(dump['kaji:state:v1']).toBe(legacyLedger);
      expect(JSON.parse(dump['kaji:state:v1']).state.entries).toHaveLength(1);
    });

    it('degrades to an empty object when the adapter cannot enumerate keys', async () => {
      const store = createStore({
        read: async () => null,
        write: async () => {},
        readCorruptStash: async () => null,
        writeCorruptStash: async () => {},
        // no dumpAll — lightweight fakes may omit it
      });
      expect(await store.dumpStorage()).toBe('{}');
    });
  });

  describe('rolling backups + auto-restore', () => {
    // A persistence with a controllable primary and preset snapshots, to
    // simulate a future build that wiped/moved the primary key but left the
    // rolling backups intact.
    const withSnapshots = (primary: string | null, snaps: Record<string, string> = {}) => {
      const snapshots = new Map(Object.entries(snaps));
      let value = primary;
      let stash: string | null = null;
      return {
        read: async () => value,
        write: async (v: string) => { value = v; },
        readCorruptStash: async () => stash,
        writeCorruptStash: async (v: string) => { stash = v; },
        snapshotIds: async () => [...snapshots.keys()],
        readSnapshot: async (id: string) => snapshots.get(id) ?? null,
        writeSnapshot: async (id: string, v: string) => { snapshots.set(id, v); },
        deleteSnapshot: async (id: string) => { snapshots.delete(id); },
        _primary: () => value,
        _snapshots: () => snapshots,
      };
    };
    const envelope = (over: Partial<AppState> = {}) =>
      JSON.stringify({ version: SCHEMA_VERSION, state: stateWith(over) });

    it('backs up each non-empty save, capped at the limit, skipping no-op repeats', async () => {
      const persistence = createMemoryPersistence();
      const store = createStore(persistence);
      for (let i = 0; i < 8; i++) {
        await store.save(stateWith({ entries: [{ ...sampleEntry, amount: 100 + i }] }));
      }
      await store.save(stateWith({ entries: [{ ...sampleEntry, amount: 107 }] })); // dup of last
      const ids = await persistence.snapshotIds!();
      expect(ids.length).toBe(5); // capped, and the duplicate added nothing
    });

    it('does not re-back-up on a non-ledger save (theme/currency toggle)', async () => {
      const persistence = createMemoryPersistence();
      const store = createStore(persistence);
      const entries = [sampleEntry]; // same reference across the two saves
      await store.save(stateWith({ entries }));
      await store.save(stateWith({ entries, theme: 'light' }));
      expect((await persistence.snapshotIds!()).length).toBe(1);
    });

    it('does not back up an empty ledger', async () => {
      const persistence = createMemoryPersistence();
      const store = createStore(persistence);
      await store.save(stateWith({ entries: [] }));
      expect((await persistence.snapshotIds!()).length).toBe(0);
    });

    it('restores the newest backup when the primary key is missing', async () => {
      const persistence = withSnapshots(null, {
        '1000-000000': envelope({ entries: [{ ...sampleEntry, amount: 500 }] }),
        '2000-000000': envelope({ entries: [sampleEntry, { ...sampleEntry, id: 'e2', amount: 999 }] }),
      });
      const store = createStore(persistence);
      const loaded = await store.load();
      expect(loaded.entries).toHaveLength(2); // the newer snapshot
      expect(store.wasLastLoadRestored()).toBe(true);
      // it rewrote the restored state to the primary key for the session
      expect(persistence._primary()).not.toBeNull();
      expect(JSON.parse(persistence._primary()!).state.entries).toHaveLength(2);
    });

    it('restores from a backup when the primary blob is corrupt', async () => {
      const persistence = withSnapshots('{ not valid json', {
        '1000-000000': envelope({ entries: [sampleEntry] }),
      });
      const store = createStore(persistence);
      const loaded = await store.load();
      expect(loaded.entries).toHaveLength(1);
      expect(store.wasLastLoadRestored()).toBe(true);
      expect(store.wasLastLoadCorrupt()).toBe(true); // the bad blob was still stashed
    });

    it('respects a valid empty ledger and never resurrects it from a backup', async () => {
      // A legitimately-empty primary (e.g. entries deleted one by one) must win,
      // even while older non-empty snapshots still exist.
      const persistence = withSnapshots(envelope({ entries: [] }), {
        '1000-000000': envelope({ entries: [sampleEntry] }),
      });
      const store = createStore(persistence);
      const loaded = await store.load();
      expect(loaded.entries).toHaveLength(0);
      expect(store.wasLastLoadRestored()).toBe(false);
    });

    it('falls back to defaults when the primary is missing and no backup exists', async () => {
      const store = createStore(withSnapshots(null, {}));
      expect(await store.load()).toEqual(DEFAULT_STATE);
      expect(store.wasLastLoadRestored()).toBe(false);
    });

    it('clearSnapshots stops a later restore, so an intentional wipe stays wiped', async () => {
      const persistence = createMemoryPersistence();
      const first = createStore(persistence);
      await first.save(stateWith({ entries: [sampleEntry] }));
      expect((await persistence.snapshotIds!()).length).toBe(1);

      await first.clearSnapshots();
      expect((await persistence.snapshotIds!()).length).toBe(0);

      // Simulate the primary going missing after the wipe: no backup to restore.
      const wiped = createStore(withSnapshots(null, {}));
      expect(await wiped.load()).toEqual(DEFAULT_STATE);
      expect(wiped.wasLastLoadRestored()).toBe(false);
    });
  });
});
