import { ComponentProps, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Modal, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { Href, Tabs, router, usePathname } from 'expo-router';
import Animated, { FadeIn, FadeInDown, FadeInLeft, FadeInRight, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../../src/theme/colors';
import { DURATION, MOTION_EASING, SPRING } from '../../src/theme/motion';
import { RADII } from '../../src/theme/radii';
import { dockHeight as measureDockHeight } from '../../src/theme/spacing';
import { AppText as Text } from '../../src/ui/AppText';
import { setBodySection, useBodySection, type BodySection } from '../../src/ui/bodySection';
import { Pressable } from '../../src/ui/Pressable';
import { logAppOpenedToday, logFunnelEvent } from '../../src/db/funnelLog';
import { trackScreenFocus } from '../../src/core/flightRecorder';
import { PrototypeIcon, PrototypeIconName } from '../../src/ui/PrototypeIcon';
import { QuickLogSheet } from '../../src/ui/QuickLogSheet';
import { useDatabaseContext } from '../../src/ui/useDatabaseContext';
import { getDatabaseContext } from '../../src/db/sqlite';
import { loadVitalityPin, saveVitalityPin } from '../../src/db/workspacePreferences';
import { Button } from '../../src/ui/Button';
import { useActiveWorkout } from '../../src/ui/activeWorkoutStore';

export const unstable_settings = { anchor: 'today' };

type NavItem = { key: string; title: string; icon: PrototypeIconName };

const rootItems: NavItem[] = [
  { key: 'today', title: 'Today', icon: 'dashboard' },
  { key: 'stats', title: 'Progress', icon: 'progress' },
  { key: 'goals', title: 'Goals', icon: 'chapters' },
  { key: 'body', title: 'Vitality', icon: 'body' },
  { key: 'more', title: 'More', icon: 'more' },
];
const vitalityItems: (NavItem & { key: BodySection })[] = [
  { key: 'Train', title: 'Train', icon: 'body' },
  { key: 'Fuel', title: 'Fuel', icon: 'meal' },
  { key: 'Records', title: 'Records', icon: 'bars' },
];
const moreItems: { name: string; title: string; icon: PrototypeIconName; href: Href }[] = [
  { name: 'habits', title: 'Actions', icon: 'habit', href: '/(tabs)/habits' },
  { name: 'body', title: 'Vitality', icon: 'body', href: '/(tabs)/body' },
  { name: 'routines', title: 'Routines', icon: 'habit', href: '/routines' },
  { name: 'dimensions', title: 'Aspects', icon: 'chapters', href: '/dimensions' },
  { name: 'recaps', title: 'Recaps', icon: 'recaps', href: '/(tabs)/recaps' },
  { name: 'you', title: 'You', icon: 'user', href: '/(tabs)/you' },
  { name: 'settings', title: 'Settings', icon: 'gear', href: '/(tabs)/settings' },
];
const moreRoutes = moreItems.map(item => item.name);

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type BarProps = TabBarProps & {
  vitalityPinned: boolean;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  quickLogOpen: boolean;
  setQuickLogOpen: (open: boolean) => void;
  onBarHeight: (height: number) => void;
};

function FloatingTabBar({ state, emitter, navigateToTab, vitalityPinned, menuOpen, setMenuOpen, quickLogOpen, setQuickLogOpen, onBarHeight }: BarProps) {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360;
  const reduceMotion = useReducedMotion();
  const bodySection = useBodySection();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [itemsWidths, setItemsWidths] = useState({ root: 0, vitality: 0 });
  const active = state.routes[state.index]?.name;
  const inVitality = active === 'body';
  const dockMode = inVitality ? 'vitality' : 'root';
  const items = inVitality ? vitalityItems : rootItems.filter(item => vitalityPinned || item.key !== 'body');
  const dockScaleX = useSharedValue(1);
  const pillPosition = useSharedValue(0);
  const previousPillMode = useRef<boolean | null>(null);
  const narrow = width < 340;
  const orbSize = narrow ? 48 : compact ? 52 : 56;
  const dockHeight = measureDockHeight(width, fontScale);
  const dockInset = 5;

  useEffect(() => {
    if (reduceMotion) {
      dockScaleX.set(1);
      return;
    }
    dockScaleX.set(withSequence(
      withTiming(0.96, { duration: DURATION.press, easing: MOTION_EASING }),
      withSpring(1, SPRING.snap),
    ));
  }, [dockScaleX, inVitality, reduceMotion]);

  const dockPulseStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: dockScaleX.get() }] }));

  const addRotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: withSpring(quickLogOpen ? '45deg' : '0deg', SPRING.snap) }],
  }));
  const moreRotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: withSpring(menuOpen ? '90deg' : '0deg', SPRING.snap) }],
  }));

  useEffect(() => {
    void logAppOpenedToday();
  }, []);

  useEffect(() => {
    if (active) {
      void logFunnelEvent('tab_opened', active);
      trackScreenFocus(active === 'body' ? `body:${bodySection.toLowerCase()}` : active);
    }
  }, [active, bodySection]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, () => {
      setKeyboardOpen(true);
      setMenuOpen(false);
    });
    const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [setMenuOpen]);

  const rootSelection = menuOpen || (active && moreRoutes.includes(active))
    ? 'more'
    : active === 'learn' ? 'goals' : active;
  const selectedRoute = inVitality ? bodySection : rootSelection;
  const activeIndex = items.findIndex(item => item.key === selectedRoute);
  const itemWidth = itemsWidths[dockMode] / items.length;

  useEffect(() => {
    if (activeIndex < 0 || !itemWidth) return;
    const x = activeIndex * itemWidth;
    const changedMode = previousPillMode.current !== inVitality;
    previousPillMode.current = inVitality;
    pillPosition.set(reduceMotion || changedMode ? x : withSpring(x, SPRING.snap));
  }, [activeIndex, inVitality, itemWidth, pillPosition, reduceMotion]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pillPosition.get() }] }));

  function navigate(name: string) {
    const route = state.routes.find(item => item.name === name);
    if (!route) {
      if (__DEV__) console.warn(`[TabLayout] Unresolved tab route: ${name}`);
      return;
    }
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (active !== name && !event.defaultPrevented) navigateToTab(route.key);
  }

  function press(item: NavItem) {
    const vitalitySection = vitalityItems.find(section => section.key === item.key);
    if (vitalitySection) {
      setBodySection(vitalitySection.key);
    } else if (item.key === 'more') {
      setMenuOpen(!menuOpen);
    } else {
      setMenuOpen(false);
      if (item.key === 'body') setBodySection('Train');
      navigate(item.key);
    }
  }

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: dockHeight + insets.bottom + 56, display: keyboardOpen ? 'none' : 'flex' }}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="dockFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={COLORS.bg} stopOpacity="0" />
              <Stop offset="0.38" stopColor={COLORS.bg} stopOpacity="0.82" />
              <Stop offset="0.68" stopColor={COLORS.bg} stopOpacity="0.98" />
              <Stop offset="1" stopColor={COLORS.bg} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#dockFade)" />
        </Svg>
      </View>
      <View
        pointerEvents="box-none"
        onLayout={event => onBarHeight(keyboardOpen ? 0 : event.nativeEvent.layout.height)}
        style={{
          display: keyboardOpen ? 'none' : 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: narrow ? 4 : compact ? 8 : 10,
          paddingHorizontal: narrow ? 8 : compact ? 10 : 14,
          paddingTop: 8,
          paddingBottom: insets.bottom + (compact ? 10 : 14),
          backgroundColor: 'transparent',
        }}
      >
        {inVitality ? (
          <Animated.View
            entering={reduceMotion ? FadeIn.duration(DURATION.navFade) : FadeInLeft.duration(DURATION.navSwap).easing(MOTION_EASING)}
          >
            <Pressable
              accessibilityLabel="Go to Today"
              trackId="dock.body.exit_today"
              haptic="selection"
              pressSize="icon"
              onPress={() => navigate('today')}
              style={{
                width: orbSize,
                height: orbSize,
                borderRadius: orbSize / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: COLORS.surface2,
                borderWidth: 1,
                borderColor: COLORS.border,
                shadowColor: COLORS.shadow,
                shadowOffset: { width: 0, height: 12 },
                shadowOpacity: 0.45,
                shadowRadius: 16,
                elevation: 12,
              }}
            >
              <PrototypeIcon name="dashboard" size={21} color={COLORS.cream} />
            </Pressable>
          </Animated.View>
        ) : null}
        <Animated.View
          style={[
            dockPulseStyle,
            {
              flex: 1,
              height: dockHeight,
              borderRadius: dockHeight / 2,
              backgroundColor: COLORS.surface2,
              borderWidth: 1,
              borderColor: COLORS.border,
              overflow: 'hidden',
              shadowColor: COLORS.shadow,
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.45,
              shadowRadius: 16,
              elevation: 12,
            },
          ]}
        >
          {activeIndex >= 0 && itemWidth > 0 ? <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: dockInset,
                bottom: dockInset,
                left: dockInset,
                width: itemWidth,
                borderRadius: (dockHeight - dockInset * 2) / 2,
                backgroundColor: COLORS.selectedSurface,
                borderWidth: 1,
                borderColor: COLORS.creamMuted,
              },
              pillStyle,
            ]}
          /> : null}
          <Animated.View
            key={dockMode}
            entering={reduceMotion ? FadeIn.duration(DURATION.navFade) : (inVitality ? FadeInRight : FadeInLeft).duration(DURATION.navSwap).easing(MOTION_EASING)}
            onLayout={event => {
              const width = event.nativeEvent.layout.width;
              setItemsWidths(current => current[dockMode] === width ? current : { ...current, [dockMode]: width });
            }}
            style={{ position: 'absolute', top: dockInset, bottom: dockInset, left: dockInset, right: dockInset, flexDirection: 'row' }}
          >
            {items.map((item, index) => {
              const selected = index === activeIndex;
              const label = item.key === 'stats' && (width < 430 || fontScale >= 1.2) ? 'Stats' : item.title;
              return (
                <View key={item.key} style={{ flex: 1, minWidth: 0 }}>
                  <Pressable
                    accessibilityLabel={item.title}
                    accessibilityRole={item.key === 'more' ? 'button' : 'tab'}
                    accessibilityState={{ selected, ...(item.key === 'more' ? { expanded: menuOpen } : {}) }}
                    trackId={'dock.tab.' + item.key}
                    haptic="selection"
                    pressSize="control"
                    onPress={() => press(item)}
                    style={{
                      flex: 1,
                      borderRadius: (dockHeight - dockInset * 2) / 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 4,
                      gap: 2,
                      overflow: 'hidden',
                    }}
                  >
                    {item.key === 'more' && !reduceMotion ? (
                      <Animated.View style={moreRotateStyle}>
                        <PrototypeIcon name={item.icon} size={19} color={selected ? COLORS.cream : COLORS.muted} />
                      </Animated.View>
                    ) : (
                      <PrototypeIcon name={item.icon} size={19} color={selected ? COLORS.cream : COLORS.muted} />
                    )}
                    <Text variant="navLabel"
                      style={{ color: selected ? COLORS.cream : COLORS.muted, textAlign: 'center' }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </Animated.View>
        </Animated.View>
        <Pressable
          accessibilityLabel="Quick log"
          trackId="dock.quick_log"
          pressSize="icon"
          onPress={() => { setMenuOpen(false); setQuickLogOpen(true); }}
          style={{
            width: orbSize,
            height: orbSize,
            borderRadius: orbSize / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: COLORS.cream,
            overflow: 'hidden',
            shadowColor: COLORS.shadow,
            shadowOffset: { width: 0, height: 12 },
            shadowOpacity: 0.5,
            shadowRadius: 16,
            elevation: 12,
          }}
        >
          <Animated.View style={reduceMotion ? undefined : addRotateStyle}>
            <PrototypeIcon name="add" size={22} color={COLORS.ink} />
          </Animated.View>
        </Pressable>
      </View>
      <QuickLogSheet visible={quickLogOpen} contextTab={active} bodySection={bodySection} onClose={() => setQuickLogOpen(false)} />
    </View>
  );
}

export default function TabLayout() {
  const context = useDatabaseContext();
  const [pin, setPin] = useState<{ context: typeof context; value: boolean } | null>(null);
  const [savingPin, setSavingPin] = useState(false);
  const [pinErrorContext, setPinErrorContext] = useState<typeof context | null>(null);
  const vitalityPinned = pin?.context === context && pin.value;
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  const reduceMotion = useReducedMotion();
  const overlayOpen = menuOpen || quickLogOpen;
  const depthStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : withSpring(overlayOpen ? 0.968 : 1, SPRING.sheet) }],
    borderRadius: reduceMotion ? 0 : withTiming(overlayOpen ? 20 : 0, { duration: DURATION.state, easing: MOTION_EASING }),
    overflow: 'hidden',
  }));

  useEffect(() => {
    let current = true;
    void loadVitalityPin(context).then(value => {
      if (current) setPin({ context, value });
    }).catch(() => { if (current) setPinErrorContext(context); });
    return () => { current = false; };
  }, [context]);

  async function toggleVitalityPin() {
    if (savingPin || pin?.context !== context) return;
    setSavingPin(true);
    setPinErrorContext(null);
    try {
      await saveVitalityPin(context, !pin.value);
      if (getDatabaseContext() === context) setPin({ context, value: !pin.value });
    } catch {
      if (getDatabaseContext() === context) setPinErrorContext(context);
    } finally {
      setSavingPin(false);
    }
  }

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [menuOpen]);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <Animated.View
        style={[{ flex: 1 }, depthStyle]}
        importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={menuOpen}
        pointerEvents={menuOpen ? 'none' : 'auto'}
      >
        <Tabs
          backBehavior="initialRoute"
          tabBar={props => (
            <FloatingTabBar
              {...props}
              vitalityPinned={vitalityPinned}
              menuOpen={menuOpen}
              setMenuOpen={setMenuOpen}
              quickLogOpen={quickLogOpen}
              setQuickLogOpen={setQuickLogOpen}
              onBarHeight={setBarHeight}
            />
          )}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.bg } }}
        >
          <Tabs.Screen name="today" />
          <Tabs.Screen name="stats" />
          <Tabs.Screen name="goals" />
          <Tabs.Screen name="body" />
          <Tabs.Screen name="learn" />
          <Tabs.Screen name="habits" />
          <Tabs.Screen name="recaps" />
          <Tabs.Screen name="you" />
          <Tabs.Screen name="settings" />
        </Tabs>
      </Animated.View>
      <MoreMenu visible={menuOpen} bottom={barHeight} onClose={() => setMenuOpen(false)}
        vitalityPinned={vitalityPinned} pinReady={pin?.context === context} savingPin={savingPin} pinError={pinErrorContext === context}
        onTogglePin={() => void toggleVitalityPin()} />
    </View>
  );
}

function MoreMenu({ visible, bottom, onClose, vitalityPinned, pinReady, savingPin, pinError, onTogglePin }: {
  visible: boolean; bottom: number; onClose: () => void; vitalityPinned: boolean; pinReady: boolean;
  savingPin: boolean; pinError: boolean; onTogglePin: () => void;
}) {
  const pathname = usePathname();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { activeSince } = useActiveWorkout();
  if (!visible) return null;
  const bottomPadding = Math.max(bottom, 76) + 10;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: bottomPadding }}>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)} exiting={reduceMotion ? undefined : FadeOut.duration(DURATION.navSwap)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flex: 1 }}>
          <Pressable haptic={false} onPress={onClose} style={{ flex: 1 }}><View /></Pressable>
        </View>
      </Animated.View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.duration(DURATION.enter).easing(MOTION_EASING)}
        exiting={reduceMotion ? undefined : FadeOut.duration(DURATION.navSwap)}
        accessibilityViewIsModal
        style={{
          width: '100%',
          maxHeight: Math.max(96, height - bottomPadding - insets.top - 12),
          backgroundColor: COLORS.surface2,
          borderRadius: RADII.menu,
          borderWidth: 1,
          borderColor: COLORS.border,
          paddingVertical: 8,
          paddingHorizontal: 8,
          shadowColor: COLORS.shadow,
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.55,
          shadowRadius: 18,
          elevation: 16,
        }}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {activeSince !== null ? <Button label="Return to active workout" secondary onPress={() => {
            onClose();
            setBodySection('Train');
            router.navigate('/(tabs)/body');
          }} /> : null}
        {moreItems.map((item, index) => {
          const isCurrent = pathname === `/${item.name}` || pathname === item.href;
          return (
            <View key={item.name}>
              {index > 0 ? <View style={{ height: 1, backgroundColor: COLORS.border, marginHorizontal: 10 }} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.title}
                onPress={() => { onClose(); router.push(item.href); }}
                style={{
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingHorizontal: 12,
                  borderRadius: 14,
                  backgroundColor: isCurrent ? COLORS.selectedSurface : 'transparent',
                }}
              >
                <PrototypeIcon name={item.icon} size={20} color={isCurrent ? COLORS.accent : COLORS.text} />
                <Text variant="body" style={{ flex: 1, color: COLORS.text }}>{item.title}</Text>
                <View style={{ opacity: 0.5 }}><PrototypeIcon name="forward" size={16} color={COLORS.muted} /></View>
              </Pressable>
            </View>
          );
        })}
          <Button label={vitalityPinned ? 'Unpin Vitality from dock' : 'Pin Vitality to dock'} secondary
            disabled={!pinReady || savingPin} busy={savingPin} onPress={onTogglePin} />
          {pinError ? <Text accessibilityRole="alert" variant="bodySmall">Could not load or save the dock preference.</Text> : null}
          <Button label="Close menu" secondary onPress={onClose} />
        </ScrollView>
      </Animated.View>
      </View>
    </Modal>
  );
}
