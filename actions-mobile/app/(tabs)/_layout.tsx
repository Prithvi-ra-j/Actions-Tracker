import { ComponentProps, useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Tabs, router } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { QuickLogSheet } from '../../src/ui/QuickLogSheet';

const tabConfig = [
  { name: 'stats', title: 'Progress', icon: 'progress' },
  { name: 'goals', title: 'Goals', icon: 'chapters' },
  { name: 'body', title: 'Body', icon: 'body' },
] as const;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function FloatingTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [capsuleWidth, setCapsuleWidth] = useState(0);
  const active = state.routes[state.index]?.name;
  const activeIndex = menuOpen || active === 'learn' ? 3 : tabConfig.findIndex(item => item.name === active);
  const pillPosition = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const itemWidth = Math.max(0, (capsuleWidth - 12) / 4);
  useEffect(() => {
    pillPosition.set(withTiming(Math.max(activeIndex, 0) * itemWidth, { duration: 400, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }));
    pillOpacity.set(withTiming(activeIndex >= 0 && itemWidth > 0 ? 1 : 0, { duration: 250 }));
  }, [activeIndex, itemWidth, pillPosition, pillOpacity]);
  const pillStyle = useAnimatedStyle(() => ({ opacity: pillOpacity.get(), transform: [{ translateX: pillPosition.get() }] }));

  function navigate(name: string) {
    const route = state.routes.find(item => item.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (active !== name && !event.defaultPrevented) navigateToTab(route.key);
  }

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingBottom: Math.max(insets.bottom, 14), paddingTop: 6, backgroundColor: COLORS.bg }}>
        <Pressable accessibilityLabel="Dashboard" accessibilityRole="tab" accessibilityState={{ selected: active === 'today' }} onPress={() => navigate('today')} style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: active === 'today' ? '#33332f' : COLORS.surface2, borderWidth: 1, borderColor: COLORS.border }}>
          <PrototypeIcon name="dashboard" size={22} color={active === 'today' ? COLORS.text : COLORS.muted} />
        </Pressable>
        <View onLayout={event => setCapsuleWidth(event.nativeEvent.layout.width)} style={{ flex: 1, height: 64, borderRadius: 32, flexDirection: 'row', padding: 6, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border }}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 6, bottom: 6, left: 6, width: itemWidth, borderRadius: 26, backgroundColor: '#33332f' }, pillStyle]} />
          {tabConfig.map(({ name, title, icon }) => {
            const selected = active === name;
            return (
              <Pressable key={name} accessibilityLabel={title} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => navigate(name)} style={{ flex: 1, minWidth: 0, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                <PrototypeIcon name={icon} size={20} color={selected ? COLORS.text : COLORS.muted} />
                <Text numberOfLines={1} style={{ color: selected ? COLORS.text : COLORS.muted, fontFamily: 'Geist_700Bold', fontSize: 10 }}>{title}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityLabel="More" accessibilityState={{ expanded: menuOpen }} onPress={() => setMenuOpen(true)} style={{ flex: 1, minWidth: 0, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <PrototypeIcon name="more" size={20} color={activeIndex === 3 ? COLORS.text : COLORS.muted} />
            <Text style={{ color: activeIndex === 3 ? COLORS.text : COLORS.muted, fontFamily: 'Geist_700Bold', fontSize: 10 }}>More</Text>
          </Pressable>
        </View>
        <Pressable accessibilityLabel="Quick log" onPress={() => setQuickLogOpen(true)} style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cream }}>
          <PrototypeIcon name="add" size={24} color={COLORS.ink} />
        </Pressable>
      </View>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 22, backgroundColor: 'rgba(14,14,13,0.64)' }}>
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenuOpen(false)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}><View /></Pressable>
          <View accessibilityViewIsModal style={{ backgroundColor: COLORS.cream, borderRadius: 30, padding: 10, marginBottom: 60 }}>
            <Pressable accessibilityLabel="Learning" onPress={() => { setMenuOpen(false); navigate('learn'); }} style={{ minHeight: 64, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <PrototypeIcon name="learning" size={22} color={COLORS.ink} /><Text style={{ flex: 1, color: COLORS.ink, fontFamily: 'Geist_400Regular', fontSize: 17 }}>Learning</Text>
            </Pressable>
            <Pressable accessibilityLabel="Recaps" onPress={() => { setMenuOpen(false); router.push('/recaps'); }} style={{ minHeight: 64, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <PrototypeIcon name="recaps" size={22} color={COLORS.ink} /><Text style={{ flex: 1, color: COLORS.ink, fontFamily: 'Geist_400Regular', fontSize: 17 }}>Recaps</Text>
            </Pressable>
            <Pressable accessibilityLabel="Ved" onPress={() => { setMenuOpen(false); router.push('/ved'); }} style={{ minHeight: 64, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <PrototypeIcon name="ved" size={22} color={COLORS.ink} /><Text style={{ flex: 1, color: COLORS.ink, fontFamily: 'Geist_400Regular', fontSize: 17 }}>Ved</Text>
            </Pressable>
            <Pressable accessibilityLabel="Settings" onPress={() => { setMenuOpen(false); router.push('/settings'); }} style={{ minHeight: 64, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <PrototypeIcon name="settings" size={22} color={COLORS.ink} /><Text style={{ flex: 1, color: COLORS.ink, fontFamily: 'Geist_400Regular', fontSize: 17 }}>Settings</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <QuickLogSheet visible={quickLogOpen} onClose={() => setQuickLogOpen(false)} />
    </>
  );
}
export default function TabLayout() {
  return (
    <Tabs tabBar={props => <FloatingTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="today" />
      <Tabs.Screen name="stats" />
      <Tabs.Screen name="goals" />
      <Tabs.Screen name="body" />
      <Tabs.Screen name="learn" />
    </Tabs>
  );
}
