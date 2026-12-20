/**
 * Global test setup. Swaps AsyncStorage for its official in-memory mock, so the
 * default store path (which talks to real AsyncStorage) is exercisable in a Node
 * test environment. `@testing-library/react-native` v13 auto-registers its jest
 * matchers, so no explicit extend-expect import is needed.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Gesture Handler + Reanimated jest support (#45). RNGH ships a setup that stubs
// its native module; Reanimated v4 can't load its native worklets bridge under
// jest (it throws at import), so swap in its official JS mock. This lets the
// MonthPager — and anything else importing the animation stack — load in tests.
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// `@expo/vector-icons` builds its icon components with `createIconSet`, which
// loads the glyph font in an async effect and then `setState`s. Under jest that
// resolves after the test body has returned, so every render of an icon emits an
// "update was not wrapped in act(...)" warning — noise that buries real warnings
// (#73). The app uses Feather, plus Ionicons for the web tab bar's filled icons;
// swap both for a synchronous stub that forwards props (testID,
// accessibilityLabel) so queries still resolve.
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  const React = require('react');
  const Feather = ({ name, ...props }) => React.createElement(Text, props, name);
  return { Feather, Ionicons: Feather };
});

// `expo-blur`'s BlurView is a native view with no jest implementation (it throws
// at import trying to reach its native module). The floating TabBar renders one
// as its glass background; swap it for a plain View so the bar — and anything
// else adopting the glass material — mounts in tests. It forwards `style` so the
// absolute-fill positioning the capsule relies on is still assertable.
jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  const React = require('react');
  const BlurView = ({ children, ...props }) => React.createElement(View, props, children);
  return { BlurView };
});

// `expo-linear-gradient` is likewise a native view with no jest implementation.
// The TabBar uses it for the glass sheen (bar + selection lens); stub it to a
// plain View that forwards style so the bar mounts and its layout is assertable.
jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native');
  const React = require('react');
  const LinearGradient = ({ children, colors, start, end, locations, ...props }) =>
    React.createElement(View, props, children);
  return { LinearGradient };
});

// The iOS tab bar is the native UITabBar (nav/NativeTabHost), which can't run
// under jest. Keep the suite on the custom JS TabBar; NativeTabHost.test.tsx
// covers the native host with a JS stand-in for the library.
jest.mock('./nav/nativeTabs', () => ({ NATIVE_TABS: false }));
