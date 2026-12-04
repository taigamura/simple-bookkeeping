/**
 * SwitchSheet — "Switch in 30 seconds" (PRD suito-1.2 I-E).
 *
 * Shown once, on first launch with an empty ledger: three numbered steps for
 * bringing history over from Zaim / MoneyForward ME / おカネレコ, a primary
 * **Choose file** that runs the existing CSV import pipeline (the same one
 * Settings → Import data runs), and **Start fresh** to dismiss. The host owns
 * the "shown once" flag; every way out of the sheet marks it seen.
 */
import React, { type ComponentType, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { strings } from '../i18n';
import { IconButton } from '../nav/IconButton';
import { PressScale } from '../ui';
import { Txt, glowFor, metrics, useTheme } from '../theme';

interface ScrollContainerProps {
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  showsVerticalScrollIndicator?: boolean;
  children: ReactNode;
}

interface SwitchSheetProps {
  onChooseFile: () => void;
  onStartFresh: () => void;
  ScrollContainer?: ComponentType<ScrollContainerProps>;
}

export function SwitchSheet({
  onChooseFile,
  onStartFresh,
  ScrollContainer = ScrollView as ComponentType<ScrollContainerProps>,
}: SwitchSheetProps) {
  const { colors } = useTheme();
  const s = strings.moments;
  const steps = [s.switchStep1, s.switchStep2, s.switchStep3];
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Txt variant="screenTitle" style={styles.flex}>
          {s.switchTitle}
        </Txt>
        <IconButton name="x" accessibilityLabel={strings.nav.close} onPress={onStartFresh} />
      </View>
      <ScrollContainer
        style={styles.scroll}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <Txt variant="secondary" tone="muted" style={styles.subtitle}>
          {s.switchSubtitle}
        </Txt>
        <View style={[styles.steps, { backgroundColor: colors.card2 }]}>
          {steps.map((text, i) => (
            <View
              key={i}
              testID={`switch-step-${i + 1}`}
              style={[
                styles.step,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hair },
              ]}
            >
              <View
                testID={`switch-step-${i + 1}-badge`}
                style={[styles.badge, { backgroundColor: colors.positive }]}
              >
                <Txt variant="inlineAmount" tone="onPositive">
                  {i + 1}
                </Txt>
              </View>
              <Txt variant="optionLabel" tone="ink" style={styles.flex}>
                {text}
              </Txt>
            </View>
          ))}
        </View>
        <PressScale
          scale="surface"
          onPress={onChooseFile}
          accessibilityRole="button"
          accessibilityLabel={s.chooseFile}
          style={[styles.cta, { backgroundColor: colors.positive }, glowFor(colors.positive)]}
        >
          <Txt variant="listItem" tone="onPositive">
            {s.chooseFile}
          </Txt>
        </PressScale>
        <Pressable
          onPress={onStartFresh}
          accessibilityRole="button"
          accessibilityLabel={s.startFresh}
          style={({ pressed }) => [styles.textButton, pressed && { opacity: 0.6 }]}
        >
          <Txt variant="listItem" tone="positive">
            {s.startFresh}
          </Txt>
        </Pressable>
      </ScrollContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  // flex:1 under SheetBody's fixed height — see RepeatsSheet's note.
  container: { flex: 1, minHeight: 0, gap: 4 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 },
  scroll: { flex: 1, minHeight: 0 },
  body: { gap: 14, paddingBottom: 12 },
  subtitle: { lineHeight: 18 },
  steps: { borderRadius: 14, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  badge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    height: metrics.ctaHeight,
    borderRadius: metrics.ctaRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
