import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ExerciseGuide } from '../data/exerciseLibrary';
import { COLORS } from '../theme/colors';
import { DURATION, MOTION_EASING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';
import { PrototypeIcon } from './PrototypeIcon';

type LevelKey = 'beginner' | 'intermediate' | 'advanced';

const LEVEL_TABS: { key: LevelKey; label: string }[] = [
  { key: 'beginner', label: 'Beginner' },
  { key: 'intermediate', label: 'Intermediate' },
  { key: 'advanced', label: 'Advanced' },
];

export function ExerciseInfoModal({
  guide,
  onClose,
}: {
  guide: ExerciseGuide | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const [levelState, setLevelState] = useState<{ guideName: string; level: LevelKey }>({ guideName: '', level: 'beginner' });

  if (!guide) return null;

  const level: LevelKey = levelState.guideName === guide.name ? levelState.level : 'beginner';
  const setLevel = (next: LevelKey) => setLevelState({ guideName: guide.name, level: next });

  const kindLabel = guide.kind === 'cardio' ? 'Cardio' : guide.kind === 'bodyweight' ? 'Bodyweight' : 'Strength';

  return (
    <Modal visible transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}
        />
        <Pressable accessibilityLabel="Close exercise guide" haptic={false} onPress={onClose} style={{ flex: 1 }}>
          <View />
        </Pressable>
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(DURATION.enter).easing(MOTION_EASING)}
          accessibilityViewIsModal
          style={{
            backgroundColor: COLORS.surface,
            borderTopLeftRadius: RADII.sheet,
            borderTopRightRadius: RADII.sheet,
            borderWidth: 1,
            borderColor: COLORS.border,
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.md,
            paddingBottom: Math.max(insets.bottom, SPACE.lg),
            maxHeight: '84%',
          }}
        >
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border }} />
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: SPACE.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase' }}>
                  {`${kindLabel}\u00A0· ${guide.target.replaceAll(' · ', '\u00A0· ')}`}
                </Text>
                <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text, marginTop: 6 }}>{guide.name}</Text>
              </View>
              <Pressable
                accessibilityLabel="Close exercise guide"
                pressSize="icon"
                hitSlop={2}
                onPress={onClose}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center' }}
              >
                <PrototypeIcon name="close" size={16} color={COLORS.muted} />
              </Pressable>
            </View>

            <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 14, marginBottom: 12 }}>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>How to do it</Text>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 22 }}>{guide.howTo}</Text>
            </View>

            <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 14, marginBottom: 14 }}>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>Posture & cues</Text>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 22 }}>{guide.posture}</Text>
            </View>

            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Progression level</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              {LEVEL_TABS.map(tab => {
                const selected = level === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityLabel={`${tab.label} progression`}
                    accessibilityState={{ selected }}
                    haptic="selection"
                    hitSlop={2}
                    onPress={() => setLevel(tab.key)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 22,
                      borderWidth: 1,
                      borderColor: selected ? COLORS.accentBorder : COLORS.border,
                      backgroundColor: selected ? COLORS.accentSoft : COLORS.surface2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 6,
                    }}
                  >
                    <Text numberOfLines={1} style={{ color: selected ? COLORS.accent : COLORS.text, fontFamily: selected ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 12 }}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, padding: 14, marginBottom: 14 }}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 22 }}>{guide.levels[level]}</Text>
            </View>

            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Common mistakes</Text>
            <View style={{ gap: 8, marginBottom: 6 }}>
              {guide.mistakes.map(mistake => (
                <View key={mistake} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.accent, marginTop: 8 }} />
                  <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 14, lineHeight: 21, flex: 1 }}>{mistake}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
