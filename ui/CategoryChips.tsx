/**
 * CategoryChips — the horizontally-scrolling chip row in the Entry sheet. The
 * selected chip fills with the accent; the rest are soft card2 fills with muted
 * labels. Presentational: parent owns the selection and the order.
 *
 * Picking a category used to snap the chip's background straight from card2
 * to the accent, which — in a row that can hold a dozen chips and gets
 * re-tapped while someone is still deciding — reads as flicker more than as
 * selection. The accent is now a separate absolutely-positioned fill layer
 * under the label, permanently mounted at every chip and springing its
 * `opacity` between 0 and 1 (`springs.snap`, the same spring the day-cell and
 * segmented-toggle selections use, so "this got selected" feels consistent
 * across the app). The base chip keeps its card2 background underneath, so a
 * chip mid-fade-out shows the accent bleeding away rather than an abrupt hole.
 * The label's tone still flips instantly rather than fading — a label
 * crossfading through a low-contrast mid-tone is harder to read than one that
 * changes on the beat, and unlike the fill it's read as text, not as a shape.
 * `PressScale` (`surface` — a chip is a wide-ish tappable pill, not a small
 * square control) layers the usual press feedback on top of both.
 *
 * C-C (PRD suito-1.2): the row ends with a dashed "+ New" chip that becomes an
 * inline field (`onAdd`), and when the parent reorders the list (the note's
 * suggested category moving to the front) each chip glides to its new slot —
 * a FLIP layout transition on spring d16 s220 — and the row scrolls back to
 * its start so the moved chip is in view.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput } from 'react-native';
import Animated, {
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { strings } from '../i18n';
import { useTheme, useMotion, metrics, springs, withAppSpring, Txt } from '../theme';
import { PressScale } from './PressScale';

interface CategoryChipsProps {
  categories: string[];
  selected: string;
  onSelect: (category: string) => void;
  /** Shows the trailing "+ New" chip; called with the raw typed text on commit. */
  onAdd?: (name: string) => void;
}

/** FLIP spring for a chip moving to the front (PRD C-C: d16 s220). */
const REORDER = LinearTransition.springify().damping(16).stiffness(220).reduceMotion(ReduceMotion.Never);

export function CategoryChips({ categories, selected, onSelect, onAdd }: CategoryChipsProps) {
  const { enabled } = useMotion();
  const scrollRef = useRef<ScrollView>(null);
  const first = categories[0];
  const count = categories.length;
  const prevFirst = useRef(first);
  const prevCount = useRef(count);

  // A chip moved to the front: bring the row back to its start so it is seen.
  // A chip was added at the end: follow it there.
  useEffect(() => {
    if (prevFirst.current !== first) scrollRef.current?.scrollTo({ x: 0, animated: enabled });
    else if (count > prevCount.current) scrollRef.current?.scrollToEnd({ animated: enabled });
    prevFirst.current = first;
    prevCount.current = count;
  }, [first, count, enabled]);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      {categories.map((cat) => (
        <Animated.View key={cat} layout={enabled ? REORDER : undefined}>
          <Chip label={cat} active={cat === selected} onSelect={() => onSelect(cat)} />
        </Animated.View>
      ))}
      {onAdd && <NewChip onAdd={onAdd} />}
    </ScrollView>
  );
}

function Chip({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  const { colors } = useTheme();
  const { enabled } = useMotion();
  // Resolved to the initial `active` value up front so a chip that mounts
  // already selected (editing an existing entry) doesn't fade in from empty.
  const fillProgress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    fillProgress.value = enabled ? withAppSpring(active ? 1 : 0, springs.snap) : active ? 1 : 0;
  }, [active, enabled, fillProgress]);

  const fillStyle = useAnimatedStyle(() => ({ opacity: fillProgress.value }));

  return (
    <PressScale
      scale="surface"
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityValue={{ text: active ? strings.a11y.selected : strings.a11y.notSelected }}
      style={[styles.chip, { backgroundColor: colors.card2 }]}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.fill, { backgroundColor: colors.positive }, fillStyle]}
      />
      <Txt variant="listItem" tone={active ? 'onPositive' : 'muted'}>
        {label}
      </Txt>
    </PressScale>
  );
}

/**
 * The dashed "+ New" chip. Tap → the same pill becomes a text field with focus;
 * return or blur commits whatever was typed (the parent trims, dedupes and
 * ignores blanks) and the chip comes back.
 */
function NewChip({ onAdd }: { onAdd: (name: string) => void }) {
  const { colors } = useTheme();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  // Return fires submit, then unmounting the field fires blur: commit once.
  const committed = useRef(false);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    const typed = text;
    setEditing(false);
    setText('');
    if (typed.trim()) onAdd(typed);
  };

  if (editing) {
    return (
      <TextInput
        autoFocus
        value={text}
        onChangeText={setText}
        onSubmitEditing={commit}
        onBlur={commit}
        returnKeyType="done"
        accessibilityLabel={strings.entry.newCategoryLabel}
        placeholder={strings.entry.newCategoryLabel}
        placeholderTextColor={colors.dim}
        style={[
          styles.chip,
          styles.dashed,
          styles.input,
          { borderColor: colors.positive, color: colors.ink },
        ]}
      />
    );
  }

  return (
    <PressScale
      scale="surface"
      onPress={() => {
        committed.current = false;
        setEditing(true);
      }}
      accessibilityRole="button"
      accessibilityLabel={strings.entry.newCategoryLabel}
      style={[styles.chip, styles.dashed, { borderColor: colors.dim }]}
    >
      <Txt variant="listItem" tone="muted">
        {strings.entry.newCategoryChip}
      </Txt>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  chip: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: metrics.chipRadius,
    alignItems: 'center',
    justifyContent: 'center',
    // The accent fill is an absolutely-positioned sibling of the label, so it
    // needs the chip to clip it to the same rounded corners.
    overflow: 'hidden',
  },
  fill: { borderRadius: metrics.chipRadius },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed', backgroundColor: 'transparent' },
  input: { minWidth: 132, fontSize: 14.5, fontWeight: '600' },
});
