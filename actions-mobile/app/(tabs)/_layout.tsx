import { ComponentProps, useEffect, useState } from 'react';
import { BackHandler, Keyboard, Modal, Platform, useWindowDimensions, View } from 'react-native';
import { Href, Tabs, router, usePathname } from 'expo-router';
import Animated, { FadeIn, FadeInDown, FadeInLeft, FadeInRight, FadeOut, FadeOutLeft, FadeOutRight, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../../src/theme/colors';
import { DURATION, MOTION_EASING, SPRING } from '../../src/theme/motion';
import { useMotionPreference } from '../../src/theme/MotionPreference';
import { RADII } from '../../src/theme/radii';
import { AppText as Text } from '../../src/ui/AppText';
import { BodySection, setBodySection, useBodySection } from '../../src/ui/bodySection';
import { Pressable } from '../../src/ui/Pressable';
import { logAppOpenedToday, logFunnelEvent } from '../../src/db/funnelLog';
import { trackScreenFocus } from '../../src/core/flightRecorder';
import { PrototypeIcon, PrototypeIconName } from '../../src/ui/PrototypeIcon';
import { QuickLogSheet } from '../../src/ui/QuickLogSheet';

export const unstable_settings = { anchor: 'today' };

type NavItem = { key: string; title: string; icon: PrototypeIconName };

const rootItems: NavItem[] = [
  { key: 'today', title: 'Today', icon: 'dashboard' },
  { key: 'stats', title: 'Progress', icon: 'progress' },
  { key: 'goals', title: 'Chapters', icon: 'chapters' },
  { key: 'body', title: 'Body', icon: 'body' },
  { key: 'more', title: 'More', icon: 'more' },
];
const bodyItems: (NavItem & { key: BodySection })[] = [
  { key: 'Train', title: 'Train', icon: 'body' },
  { key: 'Fuel', title: 'Fuel', icon: 'meal' },
  { key: 'Records', title: 'Records', icon: 'bars' },
];
const moreItems: { name: string; title: string; icon: PrototypeIconName; href: Href }[] = [
  { name: 'habits', title: 'Habits', icon: 'habit', href: '/(tabs)/habits' },
  { name: 'recaps', title: 'Recaps', icon: 'recaps', href: '/(tabs)/recaps' },
  { name: 'you', title: 'You', icon: 'user', href: '/(tabs)/you' },
  { name: 'settings', title: 'Settings', icon: 'gear', href: '/(tabs)/settings' },
];
const moreRoutes = moreItems.map(item => item.name);

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type BarProps = TabBarProps & {
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  quickLogOpen: boolean;
  setQuickLogOpen: (open: boolean) => void;
  onBarHeight: (height: number) => void;
};

function FloatingTabBar({ state, emitter, navigateToTab, menuOpen, setMenuOpen, quickLogOpen, setQuickLogOpen, onBarHeight }: BarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const bodySection = useBodySection();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [itemsWidth, setItemsWidth] = useState(0);
  const active = state.routes[state.index]?.name;
  const inBody = active === 'body' && !menuOpen;
  const items = inBody ? bodyItems : rootItems;
  const dockScaleX = useSharedValue(1);
  const pillPosition = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const todayOrbSize = compact ? 52 : 56;
  const quickSize = compact ? 52 : 56;
  const dockHeight = compact ? 58 : 62;
  const dockInset = 5;

  useEffect(() => {
    if (reduceMotion) return;
    dockScaleX.set(withSequence(
      withTiming(0.96, { duration: DURATION.press, easing: MOTION_EASING }),
      withSpring(1, SPRING.snap),
    ));
  }, [dockScaleX, inBody, reduceMotion]);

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

  const activeIndex = inBody
    ? bodyItems.findIndex(item => item.key === bodySection)
    : menuOpen || (active && moreRoutes.includes(active))
      ? 4
      : active === 'body'
        ? 3
        : active === 'goals' || active === 'learn'
          ? 2
          : active === 'stats'
            ? 1
            : active === 'today'
              ? 0
              : -1;
  const itemWidth = itemsWidth / items.length;

  useEffect(() => {
    const visible = activeIndex >= 0 && itemWidth > 0;
    if (reduceMotion) {
      pillOpacity.set(visible ? 1 : 0);
      if (visible) {
        pillPosition.set(activeIndex * itemWidth);
        pillWidth.set(itemWidth);
      }
      return;
    }
    pillOpacity.set(withTiming(visible ? 1 : 0, { duration: DURATION.state, easing: MOTION_EASING }));
    if (!visible) return;
    const x = activeIndex * itemWidth;
    pillPosition.set(withSpring(x, SPRING.snap));
    pillWidth.set(withTiming(itemWidth, { duration: DURATION.navSwap, easing: MOTION_EASING }));
  }, [activeIndex, itemWidth, pillOpacity, pillPosition, pillWidth, reduceMotion]);

  const pillStyle = useAnimatedStyle(() => ({ opacity: pillOpacity.get(), width: pillWidth.get(), transform: [{ translateX: pillPosition.get() }] }));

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
    if (inBody) {
      setBodySection(item.key as BodySection);
      return;
    }
    if (item.key === 'more') {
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
          gap: compact ? 8 : 10,
          paddingHorizontal: compact ? 10 : 14,
          paddingTop: 8,
          paddingBottom: insets.bottom + (compact ? 10 : 14),
          backgroundColor: 'transparent',
        }}
      >
        {inBody ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInLeft.duration(DURATION.navSwap).easing(MOTION_EASING)}
            exiting={reduceMotion ? undefined : FadeOutLeft.duration(DURATION.navSwap).easing(MOTION_EASING)}
          >
            <Pressable
              accessibilityLabel="Today"
              accessibilityRole="tab"
              trackId="dock.body.exit_today"
              haptic="selection"
              pressSize="icon"
              onPress={() => { setMenuOpen(false); navigate('today'); }}
              style={{
                width: todayOrbSize,
                height: dockHeight,
                borderRadius: dockHeight / 2,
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
              <PrototypeIcon name="dashboard" size={19} color={COLORS.cream} />
              <Text style={{ color: COLORS.cream, fontFamily: 'Geist_400Regular', fontSize: compact ? 9.5 : 10, marginTop: 1 }}>Today</Text>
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
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: dockInset,
                bottom: dockInset,
                left: dockInset,
                borderRadius: (dockHeight - dockInset * 2) / 2,
                backgroundColor: COLORS.selectedSurface,
                borderWidth: 1,
                borderColor: COLORS.creamMuted,
              },
              pillStyle,
            ]}
          />
          <Animated.View
            key={inBody ? 'body-dock' : 'root-dock'}
            entering={reduceMotion ? undefined : (inBody ? FadeInRight : FadeInLeft).duration(DURATION.navSwap).easing(MOTION_EASING)}
            exiting={reduceMotion ? undefined : (inBody ? FadeOutLeft : FadeOutRight).duration(DURATION.navSwap).easing(MOTION_EASING)}
            onLayout={event => setItemsWidth(event.nativeEvent.layout.width)}
            style={{ position: 'absolute', top: dockInset, bottom: dockInset, left: dockInset, right: dockInset, flexDirection: 'row' }}
          >
            {items.map((item, index) => {
              const selected = index === activeIndex;
              const label = !inBody && compact && item.key === 'stats'
                ? 'Stats'
                : !inBody && compact && item.key === 'goals'
                  ? 'Goals'
                  : item.title;
              return (
                <View key={item.key} style={{ flex: 1, minWidth: 0 }}>
                  <Pressable
                    accessibilityLabel={item.title}
                    accessibilityRole={!inBody && item.key === 'more' ? 'button' : 'tab'}
                    accessibilityState={{ selected, ...(!inBody && item.key === 'more' ? { expanded: menuOpen } : {}) }}
                    trackId={inBody ? `dock.body.${item.key.toLowerCase()}` : `dock.tab.${item.key}`}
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
                    {!inBody && item.key === 'more' && !reduceMotion ? (
                      <Animated.View style={moreRotateStyle}>
                        <PrototypeIcon name={item.icon} size={19} active={selected} color={selected ? COLORS.cream : COLORS.disabledText} />
                      </Animated.View>
                    ) : (
                      <PrototypeIcon name={item.icon} size={19} active={selected} color={selected ? COLORS.cream : COLORS.disabledText} />
                    )}
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                      style={{ color: selected ? COLORS.cream : COLORS.disabledText, fontFamily: selected ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: compact ? 10 : 10.5, letterSpacing: 0.1 }}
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
            width: quickSize,
            height: dockHeight,
            borderRadius: dockHeight / 2,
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const overlayOpen = menuOpen || quickLogOpen;
  const depthStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : withSpring(overlayOpen ? 0.968 : 1, SPRING.sheet) }],
    borderRadius: reduceMotion ? 0 : withTiming(overlayOpen ? 20 : 0, { duration: DURATION.state, easing: MOTION_EASING }),
    overflow: 'hidden',
  }));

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
      <MoreMenu visible={menuOpen} bottom={barHeight} onClose={() => setMenuOpen(false)} />
    </View>
  );
}

function MoreMenu({ visible, bottom, onClose }: { visible: boolean; bottom: number; onClose: () => void }) {
  const pathname = usePathname();
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: Math.max(bottom, 76) + 10 }}>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)} exiting={reduceMotion ? undefined : FadeOut.duration(DURATION.navSwap)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}>
        <Pressable accessibilityLabel="Close menu" haptic={false} onPress={onClose} style={{ flex: 1 }}><View /></Pressable>
      </Animated.View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.duration(DURATION.enter).easing(MOTION_EASING)}
        exiting={reduceMotion ? undefined : FadeOut.duration(DURATION.navSwap)}
        accessibilityViewIsModal
        style={{
          width: '100%',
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
                <Text style={{ flex: 1, color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>{item.title}</Text>
                <View style={{ opacity: 0.5 }}><PrototypeIcon name="forward" size={16} color={COLORS.muted} /></View>
              </Pressable>
            </View>
          );
        })}
      </Animated.View>
      </View>
    </Modal>
  );
}
