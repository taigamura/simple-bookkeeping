/**
 * EntrySheet — the New/Edit Entry sheet (slices #3 + #6 + #43). Captures a draft
 * (type · amount · category · note · repeat · weekend-shift) and hands it to the
 * host on save; the host stores either one concrete transaction or an infinite
 * recurrence rule. Recurrence rows cycle their options on tap; the weekend row
 * shows only for monthly/yearly repeats.
 *
 * With `editing` set the sheet prefills every editable field, including date,
 * and exposes a Delete action. Recurring edits clearly apply to this and future
 * occurrences.
 *
 * Presentational state only — the parent owns persistence and where the entries
 * land (it passes the target `y`/`m`/`day`).
 */
import React, { useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import {
  amountValue,
  pressKey,
  yen,
  type EntryDraft,
  type KeypadKey,
  type Repeat,
  type RecurrenceDate,
  type Transaction,
  type TxType,
  type WeekendShift,
} from '../domain';
import { formatChain, previewValue, splitExpression } from '../domain/keypad';
import { bringToFront, resolveCategory } from '../domain/categories';
import { detectLanguage, strings } from '../i18n';
import { useAi } from '../ai/AiProvider';
import type { ParsedEntry, ParseContext } from '../ai/contract';
import { suggestCategory, type SuggestHistoryItem } from '../ai/categorySuggest';
import { AiEntryLine, AI_ENTRY_LINE_HEIGHT } from '../ui/AiEntryLine';
import { CategoryChips, Keypad, PressScale, SegmentedToggle } from '../ui';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import {
  useTheme,
  useMotion,
  metrics,
  heroAmountSize,
  mono,
  springs,
  durations,
  withAppSequence,
  withAppSpring,
  withAppTiming,
  Txt,
  type Tone,
} from '../theme';
import { IconButton } from '../nav/IconButton';
import { SHEET_CHROME, WEB_FRAME_INSET } from '../nav/BottomSheet';

interface EntrySheetProps {
  expCats: string[];
  incCats: string[];
  /** Where the entry lands: current calendar cursor + selected day. */
  y: number;
  m: number;
  day: number;
  /** Current local date, used by the form's quick "today" action. */
  today: RecurrenceDate;
  symbol: string;
  /**
   * Existing concrete or projected occurrence to edit (#43).
   */
  editing?: Transaction;
  /** Draft supplied by quick-entry flows before the sheet is shown. */
  initialDraft?: EntryDraft;
  /** AI result (Calendar orb voice entry) applied once on open, like the AI
   *  text line's parse: fills what it found, nothing is saved until the CTA. */
  prefill?: ParsedEntry;
  /** Repeat preset applied once on open (Calendar repeat suggestion, PRD #145:
   *  edit the latest matching entry with repeat already set to monthly).
   *  Nothing is saved until the CTA. */
  initialRepeat?: Repeat;
  /** Settings management route: recurring cadences only and explicit stop copy. */
  repeatManagement?: boolean;
  /** Collects the draft on save; the host stores or splits the corresponding ledger item. */
  onSave: (draft: EntryDraft, weekendShift: WeekendShift) => void;
  /** Edit mode only: request deletion of `editing` (the host chooses scope). */
  onDelete?: (entry: Transaction) => void;
  onClose: () => void;
  /** Reports intrinsic form height so the host can grow with conditional rows. */
  onContentHeightChange?: (height: number) => void;
  /**
   * C-C: a category typed into the "+ New" chip. The host persists it into
   * that type's list; the sheet shows and selects it straight away regardless.
   */
  onAddCategory?: (type: TxType, name: string) => void;
  /** C-C: past entries for the note → category suggestion (history heuristic). */
  history?: readonly SuggestHistoryItem[];
  /**
   * Scrollable wrapper for the form body (#44 pattern, as Settings/Budgets
   * already do). Defaults to RN's plain `ScrollView` so this file's standalone
   * tests render outside a bottom sheet; the real app swaps in gorhom's
   * `BottomSheetScrollView` so an in-sheet drag scrolls the body rather than
   * fighting the sheet's own pan gesture.
   */
  ScrollContainer?: ComponentType<ScrollContainerProps>;
}

/** Minimal shape shared by RN's `ScrollView` and gorhom's `BottomSheetScrollView`. */
interface ScrollContainerProps {
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  showsVerticalScrollIndicator?: boolean;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  onLayout?: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}

const TYPE_OPTIONS = [
  { value: 'expense' as TxType, label: strings.common.expense },
  { value: 'income' as TxType, label: strings.common.income },
];

const REPEAT_ORDER: Repeat[] = ['never', 'daily', 'monthly', 'yearly'];
const REPEAT_LABEL: Record<Repeat, string> = strings.entry.repeatLabels;

// Cycle order starts at 'after' (Move to Monday) — the design default (§7).
const SHIFT_ORDER: WeekendShift[] = ['after', 'before', 'off'];
const SHIFT_LABEL: Record<WeekendShift, string> = strings.entry.weekendLabels;

const NO_HISTORY: readonly SuggestHistoryItem[] = [];

/** C-C: how long the note must rest before the suggestion re-runs. */
export const SUGGEST_DEBOUNCE_MS = 400;

/**
 * K-D: the chain line and the preview/caption slot are always laid out (empty
 * or not) at a height that scales with the form, so the form does not grow
 * mid-sum and the fit loop does not shrink the keys under the finger. Floors
 * keep the text legible.
 */
const sideRow = (scale: number) => ({
  height: Math.max(12, Math.round(22 * scale)),
  // Gap between chain / hero / preview: roomy at full size, gone at the floor.
  gap: scale >= 0.9 ? 4 : scale >= 0.75 ? 2 : 0,
  fontSize: Math.max(11, Math.round(14 * scale)),
});
/**
 * Hero line box as a multiple of its font size: JetBrains Mono's own box
 * (hhea ascender 1020 + descender 300 per 1000 em, no line gap). Anything
 * tighter clipped the ¥, digit and comma tops/bottoms on a real iPhone
 * (1.08em / 0.95em in build 78, owner 2026-12-04), so the hero never trims
 * it; it is smaller instead (heroAmountSize, −18%), which paid for the box.
 */
const HERO_LINE_HEIGHT = 1.32;

const next = <T,>(order: T[], value: T): T =>
  order[(order.indexOf(value) + 1) % order.length];

/**
 * Intrinsic height of the form at full size, measured on a tall screen. Used
 * only as the denominator of the compact factor below — the real height is
 * still measured at layout and reported to the host for its detent.
 */
const NATURAL_FORM_HEIGHT = 760;

/**
 * Floor for the compact factor. Each control also has its own hard floor (see
 * `MIN_KEY_HEIGHT` in `Keypad`), so this mostly bounds the fit loop below;
 * past it the remainder is taken as scroll.
 */
export const MIN_COMPACT_SCALE = 0.5;

/** The footer is outside the scaled body and must get its own room budget. */
const FOOTER_BUDGET = metrics.ctaHeight + 14;

/** Rough home-indicator / bottom safe area on native; see `useCompactScale`. */
const NATIVE_BOTTOM_ALLOWANCE = 34;

/**
 * How much the form shrinks to fit the screen it was opened on.
 *
 * The Entry sheet is a fixed-form layout with no scroll by design — you should
 * be able to see the amount, the categories and the keypad at once, because
 * entering an expense is a single glance-and-tap. That intent held until the
 * form met a short screen: at ~760px of intrinsic height it simply overran the
 * sheet's content box, and since the CTA sits at the bottom, the button you
 * came to press was the first thing clipped off. Nothing ever shrank, because
 * the host's dynamic sizing only ever grew the sheet *up to* its cap.
 *
 * So the form now scales toward its screen. The factor is derived from the
 * window rather than from a measured available height on purpose: measuring
 * would close a loop (scale → intrinsic height → sheet detent → available
 * height → scale) that can oscillate for a whole second before settling. The
 * window is an independent input, so the factor resolves in one pass.
 *
 * Scaling alone cannot cover the worst cases — the floor above stops it well
 * short — which is why it is paired with a pinned CTA and a scrolling body.
 * Scaling is what keeps an ordinary phone from scrolling a form that was
 * designed not to; the pinning is what guarantees the button is *reachable*.
 */
export function entryCompactScale(windowHeight: number, chrome: number, extra = 0): number {
  // Entry opens at the host's expanded detent. Reserve the pinned footer
  // before scaling the scrollable body;
  // otherwise the form can still be just tall enough to push 0/00 below the
  // fold even though the sheet itself is fullscreen.
  const budget = windowHeight - chrome - SHEET_CHROME - FOOTER_BUDGET;
  // `extra` is fixed-height content above the scaled form (the AI text line):
  // it does not shrink, so it comes straight out of the budget.
  return Math.max(MIN_COMPACT_SCALE, Math.min(1, (budget - extra) / NATURAL_FORM_HEIGHT));
}

function useCompactScale(extra = 0): number {
  const { height: windowHeight } = useWindowDimensions();
  // Null outside a SafeAreaProvider (isolated renders), unlike the hook.
  const insets = useContext(SafeAreaInsetsContext);
  // Everything between the window edges and the sheet's content box. On web
  // that is the phone frame's padding + border (imported from BottomSheet so
  // the two cannot drift); on native it is the status bar and home indicator,
  // approximated by `metrics.statusOffset` — which exists for exactly this
  // purpose — plus a home-indicator allowance.
  //
  // Deliberately approximated rather than read from `useSafeAreaInsets()`: that
  // hook throws outside a `SafeAreaProvider`, which would make this component
  // unrenderable in isolation, and being a few pixels out only nudges a soft
  // heuristic. The pinned CTA — not this number — is what guarantees the button
  // is reachable, so precision here buys nothing.
  const chrome =
    Platform.OS === 'web'
      ? WEB_FRAME_INSET
      : insets
        ? insets.top + insets.bottom
        : metrics.statusOffset + NATIVE_BOTTOM_ALLOWANCE;
  return entryCompactScale(windowHeight, chrome, extra);
}

const formatDate = ({ y, m, day }: RecurrenceDate): string =>
  `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const parseDate = (value: string): RecurrenceDate | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (y === 0 || m < 0 || m > 11 || day < 1) return null;
  const candidate = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(candidate.getTime()) ||
    candidate.getUTCFullYear() !== y ||
    candidate.getUTCMonth() !== m ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }
  return { y, m, day };
};

const formatTime = (date: Date): string =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const parseTime = (value: string): { hours: number; minutes: number } | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
};

const dateTimeFromParts = (date: RecurrenceDate, time: { hours: number; minutes: number }) =>
  new Date(date.y, date.m, date.day, time.hours, time.minutes, 0, 0);

const initialDateTime = (
  source: RecurrenceDate,
  timestamp?: string,
): Date => {
  const parsed = timestamp ? new Date(timestamp) : null;
  const hours = parsed && !Number.isNaN(parsed.getTime()) ? parsed.getHours() : new Date().getHours();
  const minutes =
    parsed && !Number.isNaN(parsed.getTime()) ? parsed.getMinutes() : new Date().getMinutes();
  return dateTimeFromParts(source, { hours, minutes });
};

const NativeDateTimePicker =
  Platform.OS === 'ios' && process.env.NODE_ENV !== 'test'
    ? (require('@react-native-community/datetimepicker').default as ComponentType<{
        value: Date;
        mode: 'datetime';
        display: 'spinner';
        onChange: (_event: unknown, date?: Date) => void;
        style?: StyleProp<ViewStyle>;
      }>)
    : null;

export function EntrySheet({
  expCats,
  incCats,
  y,
  m,
  day,
  today,
  symbol,
  editing,
  initialDraft,
  prefill,
  initialRepeat,
  repeatManagement = false,
  onSave,
  onDelete,
  onClose,
  onContentHeightChange,
  onAddCategory,
  history = NO_HISTORY,
  ScrollContainer = ScrollView as ComponentType<ScrollContainerProps>,
}: EntrySheetProps) {
  const { colors } = useTheme();
  const { enabled: motionEnabled } = useMotion();
  const { ai, availability } = useAi();
  // Plain-words entry (ADR-0006): new entries only, on-device model only.
  // Everywhere else the sheet is exactly what it was.
  const showAiLine =
    availability.onDevice === 'available' && editing == null && !repeatManagement;
  // The window-derived factor is only the first guess. The form's real height
  // depends on the locale, the category count and the optional rows, so after
  // layout the body is measured against its scroll viewport and, if it still
  // overflows, the factor steps down until it fits (or hits the floor). It only
  // ever shrinks while the sheet is open, so it cannot oscillate; and Entry
  // always opens at the max detent, so the viewport does not depend on it.
  const windowScale = useCompactScale(showAiLine ? AI_ENTRY_LINE_HEIGHT + 14 : 0);
  const [fit, setFit] = useState(1);
  const scale = Math.max(MIN_COMPACT_SCALE, windowScale * fit);
  const viewportHeight = useRef(0);
  const fitToViewport = () => {
    const content = bodyHeight.current;
    const viewport = viewportHeight.current;
    if (content <= 0 || viewport <= 0 || content <= viewport + 1) return;
    if (scale <= MIN_COMPACT_SCALE) return;
    // Proportional shrink under-shoots (fixed parts and floors don't scale), so
    // step at least 3% and let the next layout check again.
    setFit((f) => f * Math.min(0.97, viewport / content));
  };
  // Body and footer are measured separately and summed: the body is the part
  // that may scroll, the footer is pinned, and the host needs their total to
  // pick a detent tall enough to show both.
  const bodyHeight = useRef(0);
  const footerHeight = useRef(0);
  const reportHeight = () => {
    if (bodyHeight.current > 0 && footerHeight.current > 0) {
      onContentHeightChange?.(Math.ceil(bodyHeight.current + footerHeight.current));
    }
  };
  // Scaled spacing. Row heights keep a 40px floor for the same reason the
  // keypad keys do — below that a tap row stops being a comfortable target.
  const gap = Math.max(6, Math.round(14 * scale));
  const rowHeight = Math.max(36, Math.round(46 * scale));
  // The "Expense"/"Income" caption repeats the toggle; drop it once space is tight.
  const showAmountCaption = scale >= 0.8;
  // Latch so a double-tap cannot save twice while the host processes the save
  // and dismisses the sheet.
  const [saving, setSaving] = useState(false);
  const isEditing = editing != null;
  // Categories typed into "+ New" during this sheet, kept locally so the chip
  // appears and is selected at once, whether or not the host echoes it back.
  const [addedCats, setAddedCats] = useState<Record<TxType, string[]>>({ expense: [], income: [] });
  const catsFor = (t: TxType) =>
    addedCats[t].reduce(
      (list, name) => resolveCategory(list, name).list,
      t === 'income' ? incCats : expCats,
    );
  const [txType, setTxType] = useState<TxType>(initialDraft?.type ?? editing?.type ?? 'expense');
  const [amountStr, setAmountStr] = useState(initialDraft?.amountStr ?? (editing ? String(editing.amount) : ''));
  const [category, setCategory] = useState(
    () => initialDraft?.category ?? editing?.category ?? catsFor(editing?.type ?? 'expense')[0],
  );
  const [note, setNote] = useState(initialDraft?.note ?? editing?.note ?? '');
  // C-C suggestion state. `suggested` is the chip the note picked (marked with
  // the label and shown first); `userPicked` latches on any manual chip tap and
  // stops auto-picks for the rest of this sheet. Suggestions run for new
  // entries only, and only once the note was typed or arrived from a parse, so
  // opening an existing entry never re-categorises it.
  const [suggested, setSuggested] = useState<string | null>(null);
  const [front, setFront] = useState<string | null>(null);
  const userPicked = useRef(false);
  const [noteTouched, setNoteTouched] = useState(false);
  const lastParsed = useRef<ParsedEntry | null>(null);
  const canSuggest = editing == null && !repeatManagement;
  const [repeat, setRepeat] = useState<Repeat>(
    initialDraft?.repeat ?? initialRepeat ?? editing?.repeat ?? 'never',
  );
  const [weekendShift, setWeekendShift] = useState<WeekendShift>(
    editing?.occurrence?.weekendShift ?? 'after',
  );
  const initialDate = initialDraft
    ? { y: initialDraft.y, m: initialDraft.m, day: initialDraft.day }
    : editing?.occurrence?.scheduled ?? editing ?? { y, m, day };
  const [dateTime, setDateTime] = useState(() => initialDateTime(initialDate, editing?.timestamp));
  const [dateText, setDateText] = useState(() => formatDate(initialDate));
  const [timeText, setTimeText] = useState(() => formatTime(dateTime));
  const [dateTimePickerVisible, setDateTimePickerVisible] = useState(false);

  const value = amountValue(amountStr);
  const enteredDate = parseDate(dateText);
  const enteredTime = parseTime(timeText);
  const enteredDateTime =
    enteredDate && enteredTime ? dateTimeFromParts(enteredDate, enteredTime) : null;
  const categoryIsCurrent = catsFor(txType).includes(category);
  const canSave =
    value > 0 &&
    enteredDate !== null &&
    enteredTime !== null &&
    (!repeatManagement || categoryIsCurrent);
  // K-D: the hero is the operand being typed (or the pending operator, dimmed);
  // everything before it is the chain line; the total is the preview.
  const expression = splitExpression(amountStr);
  const heroText = expression.pendingOperator
    ? expression.current
    : yen(Number(expression.current || 0), symbol);
  const chainText = formatChain(expression.chain);
  const preview = previewValue(amountStr);
  // The hero keeps its full line box at every scale (no clipping), so on the
  // tightest forms it gives up a little more size instead: ×1 at full scale
  // easing to ×0.85 at the floor, still well above every other figure.
  const heroSize = Math.round(
    heroAmountSize(heroText) * scale * (0.85 + 0.3 * (Math.min(1, scale) - MIN_COMPACT_SCALE)),
  );
  const side = sideRow(scale);
  const showSuggestedLabel = suggested != null && suggested === category;
  const showWeekend = repeat === 'monthly' || repeat === 'yearly';
  const editsSeries =
    isEditing && ((editing.repeat ?? 'never') !== 'never' || repeat !== 'never');
  // Editing a projected occurrence (as opposed to a plain entry or a legacy
  // materialized repeat with no rule) is where the host asks "just this one,
  // or this and future?" after Save is pressed — see nav/Root's `handleSubmit`
  // and `chooseRecurringSave`. The label stays a plain "Save" here rather than
  // pre-announcing "this and future", since the actual scope is decided in
  // that follow-up, not by this button. Not in `repeatManagement`: Settings →
  // Repeats never asks (there is no "just this once" reading of editing the
  // series itself), so its label keeps truthfully saying what it always does.
  const isOccurrenceEdit = isEditing && editing.occurrence != null && !repeatManagement;
  const ctaLabel = isEditing
    ? isOccurrenceEdit
      ? strings.entry.save
      : editsSeries
        ? strings.entry.saveThisAndFuture
        : strings.entry.save
    : txType === 'income'
      ? strings.entry.addIncome
      : strings.entry.addExpense;

  const changeType = (nextType: TxType) => {
    setTxType(nextType);
    // Keep the selected category valid for the new type's list.
    if (!catsFor(nextType).includes(category)) setCategory(catsFor(nextType)[0]);
    setSuggested(null);
  };

  // K-D pop: the hero springs whenever a token is added or removed.
  const heroScale = useSharedValue(1);
  const prevTokens = useRef(expression.tokenCount);
  useEffect(() => {
    if (prevTokens.current === expression.tokenCount) return;
    prevTokens.current = expression.tokenCount;
    if (!motionEnabled) return;
    heroScale.value = withAppSequence(
      withAppTiming(1.08, { duration: durations.instant }),
      withAppSpring(1, springs.pop),
    );
  }, [expression.tokenCount, motionEnabled, heroScale]);
  const heroStyle = useAnimatedStyle(() => ({ transform: [{ scale: heroScale.value }] }));

  const pickCategory = (cat: string) => {
    userPicked.current = true;
    setSuggested(null);
    setCategory(cat);
  };

  const addCategory = (typed: string) => {
    const { list, name } = resolveCategory(catsFor(txType), typed);
    if (!name) return;
    if (list !== catsFor(txType)) {
      setAddedCats((prev) => ({ ...prev, [txType]: [...prev[txType], name] }));
      onAddCategory?.(txType, name);
    }
    pickCategory(name);
  };

  // C-C: as the note settles, pick the most likely existing category.
  const cats = catsFor(txType);
  const catsKey = cats.join('\u0000');
  useEffect(() => {
    if (!canSuggest || !noteTouched || userPicked.current) return undefined;
    const timer = setTimeout(() => {
      if (userPicked.current) return;
      const pick = suggestCategory({
        note,
        type: txType,
        categories: cats,
        history,
        parsed: lastParsed.current,
      });
      if (!pick || pick === category) return;
      setCategory(pick);
      setSuggested(pick);
      setFront(pick);
    }, SUGGEST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // `cats` is keyed by `catsKey`; `category` is read, not a trigger (a
    // suggestion setting it must not re-run the suggestion).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, txType, catsKey, history, canSuggest, noteTouched]);
  const displayCats = front && cats.includes(front) ? bringToFront(cats, front) : cats;

  // jumpToToday(): the quick "Today" action shared by both date UIs — the
  // native iOS spinner and the web/Android text fields. Keeps the entered
  // time-of-day set to the current clock time, same as first opening the sheet.
  const jumpToToday = () => {
    const now = new Date();
    const nextDate = dateTimeFromParts(today, {
      hours: now.getHours(),
      minutes: now.getMinutes(),
    });
    setDateTime(nextDate);
    setDateText(formatDate(today));
    setTimeText(formatTime(nextDate));
  };

  // applyParsed(): a model parse fills whatever it found and leaves the rest
  // as the user had it. Nothing is saved; the user still taps the CTA.
  const applyParsed = (parsed: ParsedEntry) => {
    // The on-device parse is the strongest suggestion signal (C-C step 2).
    lastParsed.current = parsed;
    setNoteTouched(true);
    const nextType = parsed.type ?? txType;
    if (nextType !== txType) setTxType(nextType);
    const cats = catsFor(nextType);
    if (parsed.category && cats.includes(parsed.category)) setCategory(parsed.category);
    else if (!cats.includes(category)) setCategory(cats[0]);
    if (parsed.amount !== undefined && parsed.amount > 0) {
      setAmountStr(String(Math.round(parsed.amount)));
    }
    if (parsed.date) {
      const time = enteredTime ?? { hours: dateTime.getHours(), minutes: dateTime.getMinutes() };
      setDateTime(dateTimeFromParts(parsed.date, time));
      setDateText(formatDate(parsed.date));
    }
    if (parsed.note) setNote(parsed.note);
  };
  const appliedPrefill = useRef<ParsedEntry | undefined>(undefined);
  useEffect(() => {
    if (!prefill || appliedPrefill.current === prefill) return;
    appliedPrefill.current = prefill;
    applyParsed(prefill);
    // applyParsed reads current form state; re-run only for a new prefill.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);
  const parseContext: ParseContext = {
    expCats,
    incCats,
    today: { y: today.y, m: today.m, day: today.day },
    locale: detectLanguage(),
  };

  const save = () => {
    if (!enteredDate || !enteredDateTime || saving) return;
    const draft = {
      type: txType,
      amountStr,
      category,
      note,
      ...enteredDate,
      timestamp: enteredDateTime.toISOString(),
      repeat,
    };
    setSaving(true);
    onSave(draft, weekendShift);
  };

  return (
    <View style={styles.host}>
      <ScrollContainer
        style={styles.bodyScroll}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
        onLayout={(event) => {
          viewportHeight.current = event.nativeEvent.layout.height;
          fitToViewport();
        }}
        // The amount is entered on the in-form keypad, but Note/Date are real
        // text inputs; without this a tap on a keypad key while the keyboard is
        // up would be eaten by the dismiss instead of registering a digit.
        keyboardShouldPersistTaps="handled"
      >
        <View
          testID="entry-content"
          style={[styles.container, { gap }]}
          onLayout={(event) => {
            bodyHeight.current = event.nativeEvent.layout.height;
            reportHeight();
            fitToViewport();
          }}
        >
          <View style={styles.topRow}>
        <View style={styles.toggleWrap}>
          {/* Active segment defaults to the theme accent + on-accent text. */}
          <SegmentedToggle options={TYPE_OPTIONS} value={txType} onChange={changeType} />
        </View>
        <IconButton name="x" accessibilityLabel={strings.nav.close} onPress={onClose} />
      </View>

      {showAiLine && (
        <AiEntryLine
          parse={(text) => ai.parseEntry(text, parseContext)}
          onParsed={applyParsed}
          scanReceipt={() => ai.scanReceipt(parseContext)}
        />
      )}

      <View testID="entry-amount" style={[styles.amountBlock, { rowGap: side.gap }]}>
        {/* Chain line: always laid out at a fixed height, empty or not, so
            typing an operator never grows the form under the finger. */}
        <View style={[styles.sideRow, { height: side.height }]}>
          <Txt
            testID="entry-chain"
            variant="inlineAmount"
            tone="dim"
            numberOfLines={1}
            style={{ fontSize: side.fontSize, lineHeight: side.height }}
          >
            {chainText}
          </Txt>
        </View>
        <Animated.View style={heroStyle}>
          <Txt
            testID="entry-hero"
            variant="heroAmount"
            tone={expression.pendingOperator ? 'faint' : txType === 'income' ? 'positive' : 'ink'}
            style={{
              fontSize: heroSize,
              letterSpacing: -0.04 * heroSize,
              lineHeight: Math.ceil(heroSize * HERO_LINE_HEIGHT),
            }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {heroText}
          </Txt>
        </Animated.View>
        <View style={[styles.sideRow, { height: side.height }]}>
          {preview !== null ? (
            <Txt
              testID="entry-preview"
              variant="inlineAmount"
              tone="positive"
              style={{ fontSize: side.fontSize, lineHeight: side.height }}
              accessibilityLabel={`${strings.entry.amountPreview} ${yen(preview, symbol)}`}
            >
              {`= ${yen(preview, symbol)}`}
            </Txt>
          ) : (
            showAmountCaption && (
              <Txt variant="microLabel" tone="dim">
                {txType === 'income' ? strings.common.income : strings.common.expense}
              </Txt>
            )
          )}
        </View>
      </View>

      {/* The suggestion label sits in the form gap above the chips (negative
          top margin) so showing it costs a few points, not a whole row. */}
      <View
        testID="entry-categories"
        style={[styles.categories, showSuggestedLabel && { marginTop: -gap }]}
      >
        {showSuggestedLabel && (
          <Txt
            variant="secondary"
            tone="positive"
            numberOfLines={1}
            style={[styles.suggestedLabel, { fontSize: Math.max(10, side.fontSize - 2), lineHeight: side.height - 1 }]}
          >
            {strings.entry.suggestedFromNote}
          </Txt>
        )}
        <CategoryChips
          categories={displayCats}
          selected={category}
          onSelect={pickCategory}
          onAdd={repeatManagement ? undefined : addCategory}
        />
      </View>
      {repeatManagement && !categoryIsCurrent && (
        <Txt variant="secondary" tone="negative" style={styles.categoryWarning}>
          {strings.repeats.chooseCurrentCategory}
        </Txt>
      )}

      <View style={[styles.rowsCard, { backgroundColor: colors.card2 }]}>
        <View style={[styles.dateSection, { minHeight: rowHeight }]}>
          <View style={[styles.dateRow, { minHeight: rowHeight }]}>
            <Txt variant="optionLabel" tone="dim">
              {strings.entry.dateRowLabel}
            </Txt>
            {NativeDateTimePicker ? (
              <View style={styles.nativeDateTimeControls}>
                <View style={styles.nativeDateFieldRow}>
                  <Pressable
                    onPress={jumpToToday}
                    accessibilityRole="button"
                    accessibilityLabel={strings.entry.useToday}
                    style={({ pressed }) => [styles.todayButton, pressed && { opacity: 0.6 }]}
                  >
                    <Txt variant="optionLabel" tone="positive">
                      {strings.entry.today}
                    </Txt>
                  </Pressable>
                  <Pressable
                    onPress={() => setDateTimePickerVisible((visible) => !visible)}
                    accessibilityRole="button"
                    accessibilityLabel={`${strings.entry.dateRowLabel} ${dateText} ${timeText}`}
                    accessibilityValue={{ text: `${dateText} ${timeText}` }}
                    accessibilityHint="Tap to choose the date and time"
                    style={({ pressed }) => [styles.nativeDateField, pressed && { opacity: 0.65 }]}
                  >
                    <Txt variant="listItem" tone="ink">
                      {dateText}
                    </Txt>
                    <Txt variant="optionLabel" tone="dim">
                      {timeText}
                    </Txt>
                  </Pressable>
                </View>
                {dateTimePickerVisible && (
                  <View style={styles.nativeDatePickerFrame}>
                    <NativeDateTimePicker
                      value={dateTime}
                      mode="datetime"
                      display="spinner"
                      onChange={(_event, nextDate) => {
                        if (!nextDate) return;
                        setDateTime(nextDate);
                        setDateText(formatDate({
                          y: nextDate.getFullYear(),
                          m: nextDate.getMonth(),
                          day: nextDate.getDate(),
                        }));
                        setTimeText(formatTime(nextDate));
                      }}
                      style={styles.nativeDatePicker}
                    />
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.dateControls}>
                <TextInput
                  value={dateText}
                  onChangeText={setDateText}
                  placeholder={strings.entry.datePlaceholder}
                  placeholderTextColor={colors.dim}
                  accessibilityLabel={`${strings.entry.dateRowLabel} ${strings.entry.datePlaceholder}`}
                  accessibilityValue={{ text: dateText }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={10}
                  returnKeyType="done"
                  style={[styles.dateInput, { color: colors.ink }]}
                />
                <TextInput
                  value={timeText}
                  onChangeText={setTimeText}
                  placeholder="HH:MM"
                  placeholderTextColor={colors.dim}
                  accessibilityLabel="Time HH:MM"
                  accessibilityValue={{ text: timeText }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={5}
                  returnKeyType="done"
                  style={[styles.timeInput, { color: colors.ink }]}
                />
                <Pressable
                  onPress={jumpToToday}
                  accessibilityRole="button"
                  accessibilityLabel={strings.entry.useToday}
                  style={({ pressed }) => [styles.todayButton, pressed && { opacity: 0.6 }]}
                >
                  <Txt variant="optionLabel" tone="positive">
                    {strings.entry.today}
                  </Txt>
                </Pressable>
              </View>
            )}
          </View>
          {(!enteredDate || !enteredTime) && (
            <Txt variant="secondary" tone="negative" style={styles.dateWarning}>
              {!enteredDate ? strings.entry.invalidDate : 'Enter a valid time.'}
            </Txt>
          )}
        </View>
        <View
          style={[
            styles.noteRow,
            {
              minHeight: rowHeight,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.hair,
            },
          ]}
        >
          <Txt variant="optionLabel" tone="dim">
            {strings.entry.noteRowLabel}
          </Txt>
          <TextInput
            value={note}
            onChangeText={(text) => {
              setNote(text);
              setNoteTouched(true);
            }}
            placeholder={strings.entry.notePlaceholder}
            placeholderTextColor={colors.dim}
            accessibilityLabel={strings.entry.noteRowLabel}
            accessibilityValue={{ text: note || strings.entry.notePlaceholder }}
            returnKeyType="done"
            style={[styles.noteInput, { color: colors.ink }]}
          />
        </View>
        <CycleRow
          height={rowHeight}
          label={strings.entry.repeatRowLabel}
          value={REPEAT_LABEL[repeat]}
          active={repeat !== 'never'}
          activeTone="positive"
          accessibilityHint={strings.a11y.recurrenceHint}
          onPress={() =>
            setRepeat((r) =>
              next(repeatManagement ? REPEAT_ORDER.slice(1) : REPEAT_ORDER, r),
            )
          }
        />
        {showWeekend && (
          <CycleRow
            height={rowHeight}
            label={strings.entry.weekendRowLabel}
            value={SHIFT_LABEL[weekendShift]}
            active={weekendShift !== 'after'}
            onPress={() => setWeekendShift((s) => next(SHIFT_ORDER, s))}
          />
        )}
      </View>

          <Keypad
            scale={scale}
            onKey={(key: KeypadKey) => setAmountStr((s) => pressKey(s, key))}
          />
        </View>
      </ScrollContainer>

      {/* Pinned footer. The CTA is the one control that must never be off
          screen — it is the whole point of opening this sheet — so it lives
          outside the scrollable body and is laid out last against the bottom
          of the sheet, whatever the body above it does. */}
      <View
        testID="entry-footer"
        style={[styles.footer, { paddingTop: gap }]}
        onLayout={(event) => {
          footerHeight.current = event.nativeEvent.layout.height;
          reportHeight();
        }}
      >
        {/* Flat: no sink shadow, no glow (owner, 2026-12-18: "remove that
            shadow"). The press is the plain `control` scale. */}
        <PressScale
          scale="control"
          onPress={save}
          disabled={!canSave || saving}
          accessibilityRole="button"
          accessibilityLabel={ctaLabel}
          // Reports only the *form's* validity, not the mid-save latch: a screen
          // reader announcing "dimmed" for 170ms after a successful save would be
          // describing an animation, which is not information.
          accessibilityState={{ disabled: !canSave }}
          style={[
            styles.cta,
            // Disabled = card2 fill + dim text; enabled = accent fill.
            { backgroundColor: canSave ? colors.positive : colors.card2 },
          ]}
        >
          <Txt variant="listItem" tone={canSave ? 'onPositive' : 'dim'}>
            {ctaLabel}
          </Txt>
        </PressScale>

        {isEditing && onDelete && (
          <Pressable
            onPress={() => onDelete(editing)}
            accessibilityRole="button"
            accessibilityLabel={repeatManagement ? strings.repeats.stopRepeat : strings.entry.deleteEntry}
            style={({ pressed }) => [styles.deleteRow, pressed && { opacity: 0.6 }]}
          >
            <Txt variant="listItem" tone="negative">
              {repeatManagement ? strings.repeats.stopRepeat : strings.entry.deleteEntry}
            </Txt>
          </Pressable>
        )}
      </View>

    </View>
  );
}

/**
 * A tappable option row inside the grouped card: sans-13 dim label on the left,
 * current value on the right. The value is dim at its default (`active` false)
 * and tinted otherwise — `activeTone` (default ink) lets Repeat go green when
 * set. A hairline top divider separates rows; the `first` row omits it.
 */
function CycleRow({
  label,
  value,
  active,
  activeTone = 'ink',
  first = false,
  height,
  onPress,
  accessibilityHint,
}: {
  label: string;
  value: string;
  active: boolean;
  activeTone?: Tone;
  first?: boolean;
  /** Compacted row height; falls back to the designed 46px. */
  height?: number;
  onPress: () => void;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={accessibilityHint}
      accessibilityValue={{ text: value }}
      style={({ pressed }) => [
        styles.row,
        height !== undefined && { height },
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hair },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Txt variant="optionLabel" tone="dim">
        {label}
      </Txt>
      <Txt variant="listItem" tone={active ? activeTone : 'dim'}>
        {value}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Fills the sheet's content box so the footer below can pin to its bottom
  // (see `footer`, which does the pinning with an auto top margin).
  host: { flex: 1 },
  // `flexShrink` (not `flex: 1`): the body takes only the room it needs on a
  // tall screen — keeping the footer directly under the keypad rather than
  // stranded at the bottom of a half-empty sheet — but yields space to the
  // pinned footer first when the sheet is too short for both.
  bodyScroll: { flexShrink: 1, flexGrow: 0 },
  bodyContent: { flexGrow: 0 },
  container: {
    // gap is supplied per-render so it can compact with the rest of the form.
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleWrap: { flex: 1 },
  amountBlock: { alignItems: 'center', paddingVertical: 2 },
  sideRow: { justifyContent: 'center' },
  categories: { gap: 2 },
  suggestedLabel: { paddingLeft: 2 },
  rowsCard: {
    borderRadius: metrics.heroRadius,
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 46,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    gap: 12,
  },
  dateSection: {
    minHeight: 46,
  },
  dateRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dateControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  nativeDateTimeControls: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  nativeDateFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  nativeDateField: {
    minHeight: 40,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
  },
  dateInput: {
    width: 94,
    minHeight: 44,
    paddingHorizontal: 0,
    fontFamily: mono.semibold,
    fontSize: 14.5,
    textAlign: 'right',
  },
  timeInput: {
    width: 58,
    minHeight: 44,
    paddingHorizontal: 0,
    fontFamily: mono.semibold,
    fontSize: 14.5,
    textAlign: 'right',
  },
  nativeDatePicker: {
    width: 220,
    height: 118,
    transform: [{ scale: 0.78 }],
  },
  nativeDatePickerFrame: {
    width: 190,
    height: 108,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayButton: {
    minHeight: 44,
    paddingLeft: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateWarning: {
    paddingBottom: 10,
    textAlign: 'right',
  },
  noteInput: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 0,
    fontSize: 14.5,
    fontWeight: '600',
    textAlign: 'right',
  },
  cta: {
    height: metrics.ctaHeight,
    borderRadius: metrics.ctaRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `marginTop: 'auto'` is what actually pins the footer to the bottom of the
  // host. `host` is `flex: 1` and `bodyScroll` deliberately sizes to its content
  // (`flexGrow: 0`), so on a tall sheet the leftover space used to collect
  // *below* the footer — Entry always opens at the max detent
  // (`defaultHeightRatio={1}` in Root), so that slack stranded the CTA ~100px
  // above the sheet's bottom edge instead of a 28px breath. An auto top margin
  // absorbs the slack above the footer instead, and resolves to 0 once the body
  // fills the sheet, so the too-short case still yields room to the footer first.
  footer: { marginTop: 'auto' },
  deleteRow: {
    minHeight: 44,
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryWarning: { textAlign: 'center' },
});
