/**
 * SettingsSheet — the Settings sheet body (slice #7). Three sections:
 * Appearance (Dark/Light), Currency (4-grid, symbol-swap only — decision 11),
 * and Categories (Expense/Income sub-tabs; each row = 2-letter code tile + label
 * + ↑/↓/✕; add field + green Add).
 *
 * Presentational only: currency and the two category lists come in as props and
 * changes are pushed straight back up via the callbacks (the parent persists).
 * Appearance still uses the theme context, which persists on its own.
 *
 * `ScrollContainer` (#44) defaults to RN's plain `ScrollView` (used by this
 * file's own standalone tests, which render outside any bottom sheet), while
 * the real app swaps in `@gorhom/bottom-sheet`'s `BottomSheetScrollView` so a
 * handle drag still dismisses/resizes the sheet while dragging the rows
 * scrolls them.
 */
import React, { useState, type ComponentType, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  CURRENCIES,
  addCategory,
  emojiFor,
  moveCategory,
  removeCategory,
  type Currency,
  type TxType,
} from '../domain';
import { strings } from '../i18n';
import { IconButton } from '../nav/IconButton';
import {
  useMotion,
  useTheme,
  metrics,
  Txt,
  type MotionPreference,
  type ThemePreference,
} from '../theme';
import { PressScale } from '../ui';
import { useAi } from '../ai/AiProvider';
import type { RemoveAds } from '../platform/useRemoveAds';

/** Minimal shape shared by RN's `ScrollView` and gorhom's `BottomSheetScrollView`. */
interface ScrollContainerProps {
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  showsVerticalScrollIndicator?: boolean;
  children: ReactNode;
}

interface SettingsSheetProps {
  currency: Currency;
  expCats: string[];
  incCats: string[];
  onChangeCurrency: (currency: Currency) => void;
  onChangeExpCats: (list: string[]) => void;
  onChangeIncCats: (list: string[]) => void;
  /** Active recurrence segments shown by the Repeats management sheet. */
  activeRepeatCount: number;
  onOpenRepeats: () => void;
  /** Drill into the Budgets sheet (#49) — Settings dismisses, Budgets presents. */
  onOpenBudgets: () => void;
  onExportData: () => void;
  onImportData: () => void;
  /** Native full-ledger backup (JSON) and restore — faithful, repeat-preserving. */
  onBackupData: () => void;
  onRestoreData: () => void;
  /** Load the fictitious demo ledger for App Store screenshots (#79).
   *  Optional so existing render helpers need not provide it. */
  onLoadSampleData?: () => void;
  /** Whether a corrupt-stash blob exists (#28) — gates the recovery row. */
  hasCorruptStash: boolean;
  onExportCorruptStash: () => void;
  /** Delete all entries and budgets (#67). */
  onDeleteAllData: () => void;
  onClose: () => void;
  /** Suito AI switches (ADR-0006). The section shows only the switches the
   *  phone supports; absent handlers hide it entirely. */
  aiNudgesEnabled?: boolean;
  onChangeAiNudges?: (enabled: boolean) => void;
  spotlightEnabled?: boolean;
  onChangeSpotlight?: (enabled: boolean) => void;
  /** "Remove ads" + "Restore purchases" (ADR-0009). Absent hides the section. */
  removeAds?: RemoveAds;
  /** Scrollable wrapper for the rows below the header (#44); see file header. */
  ScrollContainer?: ComponentType<ScrollContainerProps>;
}

const CAT_TABS = [
  { value: 'expense' as TxType, label: strings.common.expense },
  { value: 'income' as TxType, label: strings.common.income },
];

export function SettingsSheet({
  currency,
  expCats,
  incCats,
  onChangeCurrency,
  onChangeExpCats,
  onChangeIncCats,
  activeRepeatCount,
  onOpenRepeats,
  onOpenBudgets,
  onExportData,
  onImportData,
  onBackupData,
  onRestoreData,
  onLoadSampleData = () => {},
  hasCorruptStash,
  onExportCorruptStash,
  onDeleteAllData,
  onClose,
  aiNudgesEnabled = true,
  onChangeAiNudges,
  spotlightEnabled = true,
  onChangeSpotlight,
  removeAds,
  ScrollContainer = ScrollView as ComponentType<ScrollContainerProps>,
}: SettingsSheetProps) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Txt variant="screenTitle">{strings.nav.settings}</Txt>
        <IconButton name="x" accessibilityLabel={strings.nav.close} onPress={onClose} />
      </View>
      <ScrollContainer
        style={styles.scroll}
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
      >
        {removeAds && <RemoveAdsSection {...removeAds} />}
        <Appearance />
        <Motion />
        <AiSection
          nudgesEnabled={aiNudgesEnabled}
          onChangeNudges={onChangeAiNudges}
          spotlightEnabled={spotlightEnabled}
          onChangeSpotlight={onChangeSpotlight}
        />
        <CurrencyGrid value={currency} onChange={onChangeCurrency} />
        <Categories
          expCats={expCats}
          incCats={incCats}
          onChangeExpCats={onChangeExpCats}
          onChangeIncCats={onChangeIncCats}
        />
        <RepeatsLink count={activeRepeatCount} onPress={onOpenRepeats} />
        <BudgetsLink onPress={onOpenBudgets} />
        <DataActions
          onExportData={onExportData}
          onImportData={onImportData}
          onBackupData={onBackupData}
          onRestoreData={onRestoreData}
          onLoadSampleData={onLoadSampleData}
          hasCorruptStash={hasCorruptStash}
          onExportCorruptStash={onExportCorruptStash}
          onDeleteAllData={onDeleteAllData}
        />
      </ScrollContainer>
    </View>
  );
}

/**
 * "Ads" (ADR-0009): the one-time Remove ads purchase, priced by StoreKit (the
 * localized string, never a hardcoded number), and Restore purchases, which
 * App Review requires next to any non-consumable. First in the sheet so the
 * purchase is easy to find. Owned → a thank-you line instead of the buy row.
 */
function RemoveAdsSection({ owned, price, busy, onBuy, onRestore }: RemoveAds) {
  const { colors } = useTheme();
  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    styles.linkRow,
    { backgroundColor: pressed ? colors.card3 : colors.card2, opacity: busy ? 0.6 : 1 },
  ];
  return (
    <Section label={strings.ads.section} hint={owned ? undefined : strings.ads.sectionHint}>
      <View testID="settings-ads" style={styles.adsRows}>
        {owned ? (
          <View
            testID="settings-ads-owned"
            style={[styles.linkRow, { backgroundColor: colors.card2 }]}
          >
            <Txt variant="listItem" tone="positive" style={styles.linkLabel}>
              {strings.ads.owned}
            </Txt>
          </View>
        ) : (
          <Pressable
            testID="settings-remove-ads"
            onPress={onBuy}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`${strings.ads.removeAds}${price ? `, ${price}` : ''}`}
            accessibilityState={{ disabled: busy, busy }}
            style={rowStyle}
          >
            <Txt variant="listItem" tone="ink" style={styles.linkLabel}>
              {strings.ads.removeAds}
            </Txt>
            <Txt testID="settings-remove-ads-price" variant="listItem" tone="positive">
              {price ?? strings.ads.priceLoading}
            </Txt>
          </Pressable>
        )}
        <Pressable
          testID="settings-restore-purchases"
          onPress={onRestore}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={strings.ads.restore}
          accessibilityState={{ disabled: busy, busy }}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="ink" style={styles.linkLabel}>
            {strings.ads.restore}
          </Txt>
        </Pressable>
      </View>
    </Section>
  );
}

/**
 * System/Light/Dark switch. `System` follows the OS appearance; the other two
 * pin it. Selection reflects the stored *preference*, not the resolved mode —
 * so `System` stays highlighted whichever way the OS is currently leaning.
 */
function Appearance() {
  const { preference, setPreference } = useTheme();
  const MODES: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: strings.settings.system },
    { value: 'light', label: strings.settings.light },
    { value: 'dark', label: strings.settings.dark },
  ];
  return (
    <Section label={strings.settings.appearance}>
      <View style={styles.optRow}>
        {MODES.map((m) => (
          <OptBox
            key={m.value}
            label={m.label}
            active={preference === m.value}
            onPress={() => setPreference(m.value)}
          />
        ))}
      </View>
    </Section>
  );
}

/**
 * System/Full/Reduced motion switch. Same shape as Appearance above, and for
 * the same reason: `System` follows the OS reduce-motion accessibility setting,
 * the other two pin it, and the selection shows the stored *preference* so
 * `System` stays highlighted whichever way the OS is currently set.
 *
 * A three-way control rather than a toggle because "off" and "follow the OS"
 * are genuinely different answers — a user with reduce-motion on system-wide
 * may still want Kaji's motion, and a user with it off may not.
 */
function Motion() {
  const { preference, setPreference } = useMotion();
  const MODES: { value: MotionPreference; label: string }[] = [
    { value: 'system', label: strings.settings.system },
    { value: 'full', label: strings.settings.motionFull },
    { value: 'reduced', label: strings.settings.motionReduced },
  ];
  return (
    <Section label={strings.settings.motion}>
      <View style={styles.optRow}>
        {MODES.map((m) => (
          <OptBox
            key={m.value}
            label={m.label}
            active={preference === m.value}
            onPress={() => setPreference(m.value)}
          />
        ))}
      </View>
    </Section>
  );
}

/**
 * "AI" (ADR-0006): 「ふりかえりと気づき」 needs the on-device model; 「Siriと検索」
 * needs only iOS 26 (system integration). Each switch carries one line on
 * where the data goes. No cloud-model switch: compiled out of this release.
 */
function AiSection({
  nudgesEnabled,
  onChangeNudges,
  spotlightEnabled,
  onChangeSpotlight,
}: {
  nudgesEnabled: boolean;
  onChangeNudges?: (enabled: boolean) => void;
  spotlightEnabled: boolean;
  onChangeSpotlight?: (enabled: boolean) => void;
}) {
  const { availability } = useAi();
  const showNudges = availability.onDevice === 'available' && onChangeNudges !== undefined;
  const showSpotlight = availability.system === 'available' && onChangeSpotlight !== undefined;
  if (!showNudges && !showSpotlight) return null;
  return (
    <Section label={strings.ai.settingsSection}>
      <View testID="settings-ai">
        {showNudges && (
          <SwitchRow
            label={strings.ai.nudgesSwitch}
            explain={strings.ai.nudgesExplain}
            value={nudgesEnabled}
            onChange={onChangeNudges!}
            testID="settings-ai-nudges"
          />
        )}
        {showSpotlight && (
          <SwitchRow
            label={strings.ai.spotlightSwitch}
            explain={strings.ai.spotlightExplain}
            value={spotlightEnabled}
            onChange={onChangeSpotlight!}
            testID="settings-ai-spotlight"
            divider={showNudges}
          />
        )}
      </View>
    </Section>
  );
}

function SwitchRow({
  label,
  explain,
  value,
  onChange,
  testID,
  divider = false,
}: {
  label: string;
  explain: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID?: string;
  divider?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.switchRow,
        { backgroundColor: colors.card2 },
        divider ? styles.switchRowSpaced : null,
      ]}
    >
      <View style={styles.switchText}>
        <Txt variant="listItem" tone="ink">
          {label}
        </Txt>
        <Txt variant="secondary" tone="dim" style={styles.switchExplain}>
          {explain}
        </Txt>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        accessibilityHint={explain}
        trackColor={{ false: colors.card3, true: colors.positive }}
        thumbColor={colors.onDeep}
        // react-native-web colours the ON thumb from its own prop (default
        // teal); keep it the same white as the OFF thumb.
        {...({ activeThumbColor: colors.onDeep } as object)}
        ios_backgroundColor={colors.card3}
      />
    </View>
  );
}

/** Currency 4-grid — each tile swaps the symbol only (no FX). */
function CurrencyGrid({
  value,
  onChange,
}: {
  value: Currency;
  onChange: (currency: Currency) => void;
}) {
  return (
    <Section label={strings.settings.currency}>
      <View style={styles.optRow}>
        {CURRENCIES.map((c) => (
          <OptBox
            key={c.code}
            label={`${c.symbol} ${c.code}`}
            active={c.code === value.code}
            accessibilityLabel={`${c.code} ${c.symbol}`}
            accessibilityHint={strings.a11y.symbolOnlyCurrencyHint}
            onPress={() => onChange(c)}
          />
        ))}
      </View>
    </Section>
  );
}

/** Selection tile shared by Appearance & Currency: accent-tinted fill + accent
 *  ring and accent text when active, else card2 with a muted label.
 *
 * `PressScale` (`surface` — these tiles sit several to a row, closer to the
 * CTA/option-tile case than to a small square control) is the only motion
 * added here: the border-color and text-tone flips between active/inactive
 * stay instant, same as everywhere else in Settings, since this tile is read
 * as a discrete choice (Light vs Dark, ¥ vs $) rather than a value sliding
 * between two states. */

function OptBox({
  label,
  active,
  accessibilityLabel,
  accessibilityHint,
  onPress,
}: {
  label: string;
  active: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressScale
      scale="surface"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityValue={{ text: active ? strings.a11y.selected : strings.a11y.notSelected }}
      style={[
        styles.optBox,
        active
          ? { backgroundColor: colors.card2, borderColor: colors.positive }
          : { backgroundColor: colors.card2, borderColor: 'transparent' },
      ]}
    >
      <Txt variant="optionLabel" tone={active ? 'positive' : 'muted'} numberOfLines={1}>
        {label}
      </Txt>
    </PressScale>
  );
}

/** Category editor with Expense/Income sub-tabs. */
function Categories({
  expCats,
  incCats,
  onChangeExpCats,
  onChangeIncCats,
}: {
  expCats: string[];
  incCats: string[];
  onChangeExpCats: (list: string[]) => void;
  onChangeIncCats: (list: string[]) => void;
}) {
  const { colors } = useTheme();
  const [tab, setTab] = useState<TxType>('expense');
  const [draft, setDraft] = useState('');

  const list = tab === 'income' ? incCats : expCats;
  const apply = tab === 'income' ? onChangeIncCats : onChangeExpCats;

  const add = () => {
    const nextList = addCategory(list, draft);
    if (nextList !== list) apply(nextList);
    setDraft('');
  };

  return (
    <View style={styles.section}>
      <View style={styles.catHeader}>
        <Txt variant="microLabel" tone="dim">
          {strings.settings.categories}
        </Txt>
        <View style={styles.pillGroup}>
          {CAT_TABS.map((t) => {
            const active = tab === t.value;
            return (
              <Pressable
                key={t.value}
                onPress={() => {
                  setTab(t.value);
                  setDraft('');
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t.label}
                accessibilityValue={{ text: active ? strings.a11y.selected : strings.a11y.notSelected }}
                style={[
                  styles.miniPill,
                  { backgroundColor: active ? colors.positive : colors.card2 },
                ]}
              >
                <Txt variant="microLabel" tone={active ? 'onPositive' : 'muted'}>
                  {t.label}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.catCard, { backgroundColor: colors.card2 }]}>
        {list.map((cat, i) => (
          <View
            key={cat}
            style={[
              styles.catRow,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hair },
            ]}
          >
            <View style={[styles.codeTile, { backgroundColor: colors.card3 }]}>
              {/* Decorative: the category name is the label right beside it. */}
              <Txt
                style={styles.emoji}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {emojiFor(cat)}
              </Txt>
            </View>
            <Txt variant="listItem" tone="ink" style={styles.catLabel} numberOfLines={1}>
              {cat}
            </Txt>
            <IconButton
              name="arrow-up"
              size={15}
              accessibilityLabel={strings.settings.moveCategoryUp(cat)}
              onPress={() => apply(moveCategory(list, i, -1))}
            />
            <IconButton
              name="arrow-down"
              size={15}
              accessibilityLabel={strings.settings.moveCategoryDown(cat)}
              onPress={() => apply(moveCategory(list, i, 1))}
            />
            <IconButton
              name="x"
              size={15}
              tone="negative"
              accessibilityLabel={strings.settings.removeCategory(cat)}
              onPress={() => apply(removeCategory(list, i))}
            />
          </View>
        ))}
      </View>

      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={add}
          placeholder={strings.settings.addCategory}
          placeholderTextColor={colors.dim}
          accessibilityLabel={strings.a11y.categoryName}
          accessibilityValue={{ text: draft || strings.budgets.none }}
          returnKeyType="done"
          style={[
            styles.input,
            { backgroundColor: colors.card2, color: colors.ink },
          ]}
        />
        <Pressable
          onPress={add}
          disabled={draft.trim().length === 0}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.addCategory}
          accessibilityState={{ disabled: draft.trim().length === 0 }}
          style={[
            styles.addBtn,
            {
              backgroundColor: colors.positive,
              opacity: draft.trim().length === 0 ? 0.4 : 1,
            },
          ]}
        >
          <Txt variant="listItem" tone="onPositive">
            {strings.common.add}
          </Txt>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Drill-in row to the Budgets sheet (#49): tapping swaps this sheet for the
 * Budgets one (never stacked); its Done returns here.
 */
function BudgetsLink({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Section label={strings.budgets.title}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={strings.budgets.title}
        style={({ pressed }) => [
          styles.linkRow,
          { backgroundColor: pressed ? colors.card3 : colors.card2 },
        ]}
      >
        <Txt variant="listItem" tone="ink" style={styles.linkLabel}>
          {strings.budgets.title}
        </Txt>
        <Txt variant="listItem" tone="dim">
          ›
        </Txt>
      </Pressable>
    </Section>
  );
}

function RepeatsLink({ count, onPress }: { count: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Section label={strings.repeats.title}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={strings.repeats.title}
        style={({ pressed }) => [
          styles.linkRow,
          { backgroundColor: pressed ? colors.card3 : colors.card2 },
        ]}
      >
        <Txt variant="listItem" tone="ink" style={styles.linkLabel}>
          {strings.repeats.title}
        </Txt>
        <Txt variant="secondary" tone="dim">
          {strings.repeats.activeCount(count)}
        </Txt>
        <Txt variant="listItem" tone="dim">
          ›
        </Txt>
      </Pressable>
    </Section>
  );
}

/**
 * Export/Import-from-Zaim (#24, #12), the Load sample data action for App Store
 * screenshots (#79), the conditional unreadable-backup recovery row (#28), and
 * the Delete all data action (#67). Premium/ads stripped for v1 (#23).
 */
/**
 * "NEW" on the Import/Export rows for the 1.2.0 switch push (PRD I-E). A
 * release constant on purpose: turn it off for the next version.
 */
export const SHOW_NEW_DATA_BADGES = true;

function NewBadge() {
  const { colors } = useTheme();
  return (
    <View testID="new-badge" style={[styles.newBadge, { backgroundColor: colors.positive }]}>
      <Txt variant="microLabel" tone="onPositive" style={styles.newBadgeText}>
        {strings.moments.newBadge}
      </Txt>
    </View>
  );
}

function DataActions({
  onExportData,
  onImportData,
  onBackupData,
  onRestoreData,
  onLoadSampleData,
  hasCorruptStash,
  onExportCorruptStash,
  onDeleteAllData,
}: {
  onExportData: () => void;
  onImportData: () => void;
  onBackupData: () => void;
  onRestoreData: () => void;
  onLoadSampleData: () => void;
  hasCorruptStash: boolean;
  onExportCorruptStash: () => void;
  onDeleteAllData: () => void;
}) {
  const { colors } = useTheme();
  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    styles.dataBtn,
    { backgroundColor: pressed ? colors.card3 : colors.card2 },
  ];
  return (
    <>
      {/* Interop with other budgeting apps: lossy CSV, in and out. Import merges. */}
      <Section label={strings.settings.dataTransfer} hint={strings.settings.dataTransferHint}>
        <Pressable
          onPress={onExportData}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.exportData}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="ink">
            {strings.settings.exportData}
          </Txt>
          {SHOW_NEW_DATA_BADGES && <NewBadge />}
        </Pressable>

        <Pressable
          onPress={onImportData}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.importData}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="ink">
            {strings.settings.importData}
          </Txt>
          {SHOW_NEW_DATA_BADGES && <NewBadge />}
        </Pressable>
      </Section>

      {/* Native full-state snapshot: faithful, round-trippable. Restore replaces all. */}
      <Section label={strings.settings.dataBackup} hint={strings.settings.dataBackupHint}>
        <Pressable
          onPress={onBackupData}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.backupData}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="ink">
            {strings.settings.backupData}
          </Txt>
        </Pressable>

        <Pressable
          onPress={onRestoreData}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.restoreData}
          accessibilityHint={strings.settings.restoreConfirmMessage}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="ink">
            {strings.settings.restoreData}
          </Txt>
        </Pressable>
      </Section>

      {/* Data-management actions: demo data, #28 recovery, and the destructive wipe. */}
      <Section label={strings.settings.data}>
        <Pressable
          onPress={onLoadSampleData}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.loadSampleData}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="ink">
            {strings.settings.loadSampleData}
          </Txt>
        </Pressable>

        {hasCorruptStash && (
          <Pressable
            onPress={onExportCorruptStash}
            accessibilityRole="button"
            accessibilityLabel={strings.settings.exportUnreadableBackup}
            style={rowStyle}
          >
            <Txt variant="listItem" tone="negative">
              {strings.settings.exportUnreadableBackup}
            </Txt>
          </Pressable>
        )}

        <Pressable
          onPress={onDeleteAllData}
          accessibilityRole="button"
          accessibilityLabel={strings.settings.deleteAllData}
          accessibilityHint={strings.settings.deleteAllDataConfirmMessage}
          style={rowStyle}
        >
          <Txt variant="listItem" tone="negative">
            {strings.settings.deleteAllData}
          </Txt>
        </Pressable>
      </Section>
    </>
  );
}

/** A titled settings block: micro-label (with an optional caption) over its content. */
function Section({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Txt variant="microLabel" tone="dim">
        {label}
      </Txt>
      {hint ? (
        <Txt variant="secondary" tone="dim" style={styles.sectionHint}>
          {hint}
        </Txt>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // flexShrink + minHeight:0 let this body cap to the sheet host's maxHeight
  // (#63) so the scroll region below the header bounds and scrolls, instead of
  // the whole sheet growing to full content height and running off-screen.
  container: { gap: 4, flex: 1, minHeight: 0 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  scroll: { flex: 1, minHeight: 0 },
  scrollBody: { gap: 22, paddingBottom: 4 },
  section: { gap: 10 },
  // Bind the caption to the micro-label above it (counters the section's 10px
  // gap) and give the two-line copy comfortable leading.
  sectionHint: { marginTop: -5, lineHeight: 16 },
  pill: {
    paddingHorizontal: 16,
    height: 32,
    borderRadius: metrics.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dataBtn: {
    height: 46,
    borderRadius: metrics.iconTileRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Pinned to the row's right edge, vertically centred; the label stays centred.
  newBadge: {
    position: 'absolute',
    right: 12,
    top: 14,
    height: 18,
    paddingHorizontal: 7,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newBadgeText: { fontSize: 9, letterSpacing: 1 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 46,
    borderRadius: metrics.iconTileRadius,
    paddingHorizontal: 14,
  },
  linkLabel: { flex: 1 },
  adsRows: { gap: 8 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    borderRadius: metrics.iconTileRadius,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  switchRowSpaced: { marginTop: 8 },
  switchText: { flex: 1, gap: 3 },
  switchExplain: { lineHeight: 16 },
  optRow: { flexDirection: 'row', gap: 8 },
  optBox: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pillGroup: { flexDirection: 'row', gap: 6 },
  miniPill: {
    paddingHorizontal: 12,
    height: 26,
    borderRadius: metrics.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catCard: {
    borderRadius: 14,
    paddingHorizontal: 10,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 50,
  },
  codeTile: {
    width: 34,
    height: 34,
    borderRadius: metrics.iconTileRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Sized so the tile reads as an icon, not as text in a box. */
  emoji: { fontSize: 16, lineHeight: 21 },
  catLabel: { flex: 1 },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  input: {
    flex: 1,
    height: 46,
    borderRadius: metrics.iconTileRadius,
    paddingHorizontal: 14,
    fontSize: 14.5,
  },
  addBtn: {
    height: 46,
    paddingHorizontal: 20,
    borderRadius: metrics.iconTileRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
