import { useEffect } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import { DURATION, MOTION_EASING, SPRING } from '../theme/motion';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';
import { PrototypeIcon, type PrototypeIconName } from './PrototypeIcon';

export type MenuAction = {
  label: string;
  description?: string;
  icon: PrototypeIconName;
  onPress: () => void;
};

export function ItemActionMenu({ open, title, subtitle, onClose, actions }: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  actions: MenuAction[];
}) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const translateY = useSharedValue(0);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (!open) return;
    if (reduceMotion) {
      translateY.set(0);
      backdropOpacity.set(1);
      return;
    }
    translateY.set(40);
    backdropOpacity.set(0);
    translateY.set(withSpring(0, SPRING.sheet));
    backdropOpacity.set(withTiming(1, { duration: DURATION.state, easing: MOTION_EASING }));
  }, [backdropOpacity, open, reduceMotion, translateY]);

  const dismiss = () => {
    translateY.set(0);
    onClose();
  };

  const dragDismiss = Gesture.Pan()
    .activeOffsetY([6, 6])
    .onUpdate(event => {
      const dy = event.translationY;
      translateY.set(dy > 0 ? dy : dy * 0.14);
      backdropOpacity.set(Math.max(0.15, 1 - Math.max(0, dy) / 320));
    })
    .onEnd(event => {
      if (event.translationY > 88 || event.velocityY > 700) {
        backdropOpacity.set(withTiming(0, { duration: DURATION.navSwap }));
        translateY.set(withTiming(360, { duration: DURATION.navSwap }, finished => {
          if (finished) runOnJS(dismiss)();
        }));
      } else {
        translateY.set(withSpring(0, SPRING.sheet));
        backdropOpacity.set(withTiming(1, { duration: DURATION.navSwap }));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  if (!open) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
        <Pressable accessibilityLabel="Close options" haptic={false} onPress={dismiss} style={StyleSheet.absoluteFill}>
          <View />
        </Pressable>
        <View pointerEvents="box-none" style={[styles.container, { paddingTop: insets.top + SPACE.md, paddingBottom: Math.max(insets.bottom, SPACE.md) }]}>
          <Animated.View accessibilityViewIsModal onAccessibilityEscape={dismiss} style={[styles.panel, sheetStyle]}>
            <GestureDetector gesture={dragDismiss}>
              <View style={styles.header}>
                <View style={styles.handle} />
                <View style={styles.headerText}>
                  <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>{title}</Text>
                  {subtitle ? <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text> : null}
                </View>
              </View>
            </GestureDetector>
            <ScrollView bounces={false} style={styles.listScroll} keyboardShouldPersistTaps="handled">
              <View style={styles.group}>
                {actions.map((action, index) => (
                  <View key={action.label}>
                    {index > 0 ? <View style={styles.divider} /> : null}
                    <Pressable
                      accessibilityLabel={action.description ? `${action.label}. ${action.description}` : action.label}
                      haptic="selection"
                      pressSize="control"
                      onPress={() => {
                        dismiss();
                        action.onPress();
                      }}
                      style={styles.action}
                    >
                      <View style={styles.iconWell}>
                        <PrototypeIcon name={action.icon} size={18} color={COLORS.cream} />
                      </View>
                      <View style={styles.actionCopy}>
                        <Text style={styles.actionLabel}>{action.label}</Text>
                        {action.description ? <Text numberOfLines={1} style={styles.actionDescription}>{action.description}</Text> : null}
                      </View>
                      <View style={styles.chevron}>
                        <PrototypeIcon name="forward" size={16} color={COLORS.muted} />
                      </View>
                    </Pressable>
                  </View>
                ))}
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: COLORS.overlay },
  container: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: SPACE.sm },
  panel: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.xs,
    paddingBottom: SPACE.md,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.5,
    shadowRadius: 22,
    elevation: 18,
  },
  header: { alignItems: 'stretch', paddingBottom: SPACE.sm },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginBottom: SPACE.sm },
  headerText: { paddingHorizontal: SPACE.xxs, gap: 2 },
  title: { fontFamily: 'Geist_600SemiBold', fontSize: 16, lineHeight: 22, color: COLORS.text },
  subtitle: { ...TYPOGRAPHY.caption, color: COLORS.muted },
  listScroll: { flexGrow: 0 },
  group: {
    backgroundColor: COLORS.surface2,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.border, marginLeft: 64 },
  action: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.sm,
    paddingVertical: SPACE.xs,
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCopy: { flex: 1, minWidth: 0, gap: 2 },
  actionLabel: { fontFamily: 'Geist_600SemiBold', fontSize: 15, lineHeight: 20, color: COLORS.text },
  actionDescription: { fontFamily: 'Geist_400Regular', fontSize: 12, lineHeight: 16, color: COLORS.muted },
  chevron: { opacity: 0.45 },
});
