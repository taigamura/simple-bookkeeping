/**
 * NativeTabHost — on iOS the tab bar is the OS's own UITabBar (through
 * `react-native-bottom-tabs`), not a React Native view. On iOS 26 that is
 * Apple's genuine Liquid Glass bar: the floating glass capsule, the morphing
 * selection lens and its refraction are drawn by UIKit exactly as in Apple's
 * own apps. Nothing here paints glass; hand-built replicas never read as
 * native (see the history in `TabBar.tsx`). Below iOS 26 the same code yields
 * the standard UITabBar.
 *
 * The ＋ can't sit between two system tab items, so it takes Apple's iOS 26
 * slot for a primary action: a `search`-role item, which UIKit renders as a
 * separate glass circle beside the bar (the Music / Photos layout). It is
 * `preventsDefault`, so tapping it fires `onIndexChange` without switching
 * tabs, and we open the entry sheet instead.
 *
 * `renderAccessory` fills UIKit's bottom accessory (iOS 26): the glass strip
 * that joins the bar, where the Suito AI orb lives (`OrbAccessory`). Keep it
 * either always set or always unset while mounted: the native side switches
 * view branches on its presence, which would rebuild the whole TabView.
 *
 * Web and Android keep the custom `TabBar` (Root picks via `NATIVE_TABS`).
 */
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import TabView, { useBottomTabBarHeight } from 'react-native-bottom-tabs';

import { strings } from '../i18n';
import { useTheme } from '../theme';
import type { Tab } from './types';

type RouteKey = Tab | 'add';

interface NativeTabHostProps {
  tab: Tab;
  onSelect: (tab: Tab) => void;
  onAdd: () => void;
  /** One tab's body (Root's `renderTab`). */
  render: (tab: Tab) => React.ReactNode;
  /** Bottom accessory content (iOS 26+); see the note above. */
  renderAccessory?: (props: { placement: 'inline' | 'expanded' | 'none' }) => React.ReactNode;
  /** Reports the system bar's height (only knowable inside the TabView), so
   *  Root can dock the banner ad above it (ADR-0009). */
  onBarHeight?: (height: number) => void;
}

const ROUTES = [
  {
    key: 'calendar' as RouteKey,
    title: strings.nav.calendar,
    focusedIcon: { sfSymbol: 'calendar' as const },
  },
  {
    key: 'summary' as RouteKey,
    title: strings.nav.summary,
    focusedIcon: { sfSymbol: 'chart.bar.fill' as const },
  },
  {
    key: 'add' as RouteKey,
    title: strings.nav.addEntry,
    focusedIcon: { sfSymbol: 'plus' as const },
    role: 'search' as const,
    preventsDefault: true,
  },
];

export function NativeTabHost({
  tab,
  onSelect,
  onAdd,
  render,
  renderAccessory,
  onBarHeight,
}: NativeTabHostProps) {
  const { colors } = useTheme();
  const navigationState = useMemo(
    () => ({ index: tab === 'summary' ? 1 : 0, routes: ROUTES }),
    [tab],
  );

  return (
    <TabView
      navigationState={navigationState}
      onIndexChange={(index) => {
        const key = ROUTES[index]?.key;
        if (key === 'add') onAdd();
        else if (key) onSelect(key);
      }}
      renderScene={({ route }) =>
        route.key === 'add' ? null : <Scene onBarHeight={onBarHeight}>{render(route.key as Tab)}</Scene>
      }
      tabBarActiveTintColor={colors.positive}
      hapticFeedbackEnabled
      renderBottomAccessoryView={renderAccessory}
    />
  );
}

/** A tab body, kept clear of the bar so no content hides behind it. */
function Scene({
  children,
  onBarHeight,
}: {
  children: React.ReactNode;
  onBarHeight?: (height: number) => void;
}) {
  const barHeight = useBottomTabBarHeight();
  useEffect(() => {
    onBarHeight?.(barHeight);
  }, [barHeight, onBarHeight]);
  return <View style={[styles.scene, { paddingBottom: barHeight }]}>{children}</View>;
}

const styles = StyleSheet.create({
  scene: { flex: 1 },
});
