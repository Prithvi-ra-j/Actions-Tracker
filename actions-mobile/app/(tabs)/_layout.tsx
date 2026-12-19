import { ComponentProps, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions, View } from 'react-native';
import { Href, Tabs, router, usePathname } from 'expo-router';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';
import { DURATION, CONTENT_STAGGER } from '../../src/theme/motion';
import { RADII } from '../../src/theme/radii';
import { AppText as Text } from '../../src/ui/AppText';
import { BodySection, setBodySection, useBodySection } from '../../src/ui/bodySection';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon, PrototypeIconName } from '../../src/ui/PrototypeIcon';
import { QuickLogSheet } from '../../src/ui/QuickLogSheet';

export const unstable_settings = { initialRouteName: 'today' };

type NavItem = { key: string; title: string; icon: PrototypeIconName };

const rootItems: NavItem[] = [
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
  { name: 'audits', title: 'Audits', icon: 'check', href: '/(tabs)/audits' },
  { name: 'you', title: 'You', icon: 'user', href: '/(tabs)/you' },
  { name: 'settings', title: 'Settings', icon: 'settings', href: '/(tabs)/settings' },
];
const moreRoutes = moreItems.map(item => item.name);

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type BarProps = TabBarProps & { menuOpen: boolean; setMenuOpen: (open: boolean) => void; onBarHeight: (height: number) => void };

const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

function FloatingTabBar({ state, emitter, navigateToTab, menuOpen, setMenuOpen, onBarHeight }: BarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const bodySection = useBodySection();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [itemsWidth, setItemsWidth] = useState(0);
  const active = state.routes[state.index]?.name;
  const group = active === 'body' ? 'body' : 'root';
  const [shown, setShown] = useState(group);
  const [animateItems, setAnimateItems] = useState(false);
  const lastShown = useRef(shown);
  const itemsOpacity = useSharedValue(1);
  const pillPosition = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const sideSize = compact ? 48 : 56;
  const dockHeight = compact ? 60 : 64;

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

  const items = shown === 'body' ? bodyItems : rootItems;
  const activeIndex = shown === 'body'
    ? bodyItems.findIndex(item => item.key === bodySection)
    : menuOpen || (active && moreRoutes.includes(active)) ? 3 : active === 'stats' ? 0 : active === 'goals' || active === 'learn' ? 1 : active === 'body' ? 2 : -1;
  const itemWidth = itemsWidth / items.length;
  const swapping = shown !== group;

  useEffect(() => {
    if (!swapping) return;
    itemsOpacity.set(withTiming(0, { duration: DURATION.navSwap }));
    const timer = setTimeout(() => {
      setAnimateItems(true);
      setShown(group);
      itemsOpacity.set(withTiming(1, { duration: DURATION.navSwap }));
    }, DURATION.navSwap);
    return () => clearTimeout(timer);
  }, [swapping, group, itemsOpacity]);

  useEffect(() => {
    const visible = !swapping && activeIndex >= 0 && itemWidth > 0;
    pillOpacity.set(withTiming(visible ? 1 : 0, { duration: DURATION.state }));
    if (!visible) return;
    const x = activeIndex * itemWidth;
    if (lastShown.current !== shown) {
      lastShown.current = shown;
      pillPosition.set(x);
      pillWidth.set(itemWidth);
    } else {
      pillPosition.set(withTiming(x, { duration: DURATION.enter, easing: ease }));
      pillWidth.set(withTiming(itemWidth, { duration: DURATION.enter, easing: ease }));
    }
  }, [activeIndex, itemWidth, shown, swapping, pillOpacity, pillPosition, pillWidth]);

  const pillStyle = useAnimatedStyle(() => ({ opacity: pillOpacity.get(), width: pillWidth.get(), transform: [{ translateX: pillPosition.get() }] }));
  const itemsStyle = useAnimatedStyle(() => ({ opacity: itemsOpacity.get() }));

  function navigate(name: string) {
    const route = state.routes.find(item => item.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (active !== name && !event.defaultPrevented) navigateToTab(route.key);
  }

  function press(item: NavItem) {
    if (shown === 'body') {
      setBodySection(item.key as BodySection);
      setMenuOpen(false);
      navigate('body');
    } else if (item.key === 'more') {
      setMenuOpen(!menuOpen);
    } else {
      setMenuOpen(false);
      if (item.key === 'body') setBodySection('Train');
      navigate(item.key);
    }
  }

  return (
    <>
      <View onLayout={event => onBarHeight(keyboardOpen ? 0 : event.nativeEvent.layout.height)} style={{ display: keyboardOpen ? 'none' : 'flex', flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : 8, paddingHorizontal: compact ? 8 : 14, paddingBottom: insets.bottom + (compact ? 10 : 14), backgroundColor: COLORS.bg }}>
        <Pressable accessibilityLabel="Today" accessibilityRole="tab" accessibilityState={{ selected: active === 'today' }} onPress={() => { setMenuOpen(false); navigate('today'); }} style={{ width: sideSize, height: sideSize, borderRadius: sideSize / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: active === 'today' ? COLORS.accent : COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.shadow, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 12 }}>
          <PrototypeIcon name="dashboard" size={22} color={active === 'today' ? COLORS.onAccent : COLORS.muted} />
        </Pressable>
        <View style={{ flex: 1, height: dockHeight, borderRadius: dockHeight / 2, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.shadow, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 12 }}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 6, bottom: 6, left: 6, borderRadius: dockHeight / 2 - 6, backgroundColor: COLORS.accent }, pillStyle]} />
          <Animated.View onLayout={event => setItemsWidth(event.nativeEvent.layout.width)} style={[{ position: 'absolute', top: 6, bottom: 6, left: 6, right: 6, flexDirection: 'row' }, itemsStyle]}>
            {items.map((item, index) => {
              const selected = index === activeIndex;
              const label = compact && item.key === 'stats'
                ? 'Stats'
                : compact && item.key === 'goals'
                  ? 'Goals'
                  : item.title;
              return (
                <Animated.View key={`${shown}-${item.key}`} entering={animateItems ? FadeInDown.delay(index * CONTENT_STAGGER).duration(DURATION.enter) : undefined} style={{ flex: 1, minWidth: 0 }}>
                  <Pressable accessibilityLabel={item.title} accessibilityRole={item.key === 'more' ? 'button' : 'tab'} accessibilityState={{ selected, ...(item.key === 'more' ? { expanded: menuOpen } : {}) }} onPress={() => press(item)} style={{ flex: 1, borderRadius: dockHeight / 2 - 6, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                    <PrototypeIcon name={item.icon} size={20} color={selected ? COLORS.onAccent : COLORS.muted} />
                    <Text numberOfLines={1} style={{ color: selected ? COLORS.onAccent : COLORS.muted, fontFamily: 'Geist_600SemiBold', fontSize: compact ? 10 : 11, letterSpacing: 0.15 }}>{label}</Text>
                  </Pressable>
                </Animated.View>
              );
            })}
          </Animated.View>
        </View>
        <Pressable accessibilityLabel="Quick log" onPress={() => { setMenuOpen(false); setQuickLogOpen(true); }} style={{ width: sideSize, height: sideSize, borderRadius: sideSize / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cream, shadowColor: COLORS.shadow, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 12 }}>
          <PrototypeIcon name="add" size={24} color={COLORS.ink} />
        </Pressable>
      </View>
      <QuickLogSheet visible={quickLogOpen} onClose={() => setQuickLogOpen(false)} />
    </>
  );
}

export default function TabLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <Tabs tabBar={props => <FloatingTabBar {...props} menuOpen={menuOpen} setMenuOpen={setMenuOpen} onBarHeight={setBarHeight} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.bg } }}>
        <Tabs.Screen name="today" />
        <Tabs.Screen name="stats" />
        <Tabs.Screen name="goals" />
        <Tabs.Screen name="body" />
        <Tabs.Screen name="learn" options={{ href: null }} />
        <Tabs.Screen name="habits" options={{ href: null }} />
        <Tabs.Screen name="recaps" options={{ href: null }} />
        <Tabs.Screen name="audits" options={{ href: null }} />
        <Tabs.Screen name="ved" options={{ href: null }} />
        <Tabs.Screen name="you" options={{ href: null }} />
        <Tabs.Screen name="settings" options={{ href: null }} />
      </Tabs>
      {menuOpen ? <MoreMenu bottom={barHeight} onClose={() => setMenuOpen(false)} /> : null}
    </View>
  );
}

function MoreMenu({ bottom, onClose }: { bottom: number; onClose: () => void }) {
  const pathname = usePathname();
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom, justifyContent: 'center', paddingHorizontal: 22 }}>
      <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}>
        <Pressable accessibilityLabel="Close menu" haptic={false} onPress={onClose} style={{ flex: 1 }}><View /></Pressable>
      </Animated.View>
      <Animated.View entering={FadeInDown.duration(340).easing(ease)} exiting={FadeOut.duration(200)} accessibilityViewIsModal style={{ backgroundColor: COLORS.cream, borderRadius: RADII.menu, padding: 10, marginBottom: 60 }}>
        {moreItems.map(item => (
          <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => { onClose(); router.push(item.href); }} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 22, backgroundColor: pathname === `/${item.name}` || pathname === item.href ? COLORS.selectedCream : 'transparent' }}>
            <PrototypeIcon name={item.icon} size={22} color={COLORS.ink} />
            <Text style={{ flex: 1, color: COLORS.ink, fontFamily: 'Geist_400Regular', fontSize: 17 }}>{item.title}</Text>
            <View style={{ opacity: 0.45 }}><PrototypeIcon name="forward" size={18} color={COLORS.ink} /></View>
          </Pressable>
        ))}
      </Animated.View>
    </View>
  );
}
