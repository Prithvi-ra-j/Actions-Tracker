import { View } from 'react-native';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { COPY } from '../../copy';
import { ACTIVE_GROWTH_AREAS, GROWTH_AREAS, GrowthAreaKey } from '../../data/growthAreas';
import { STARTER_HABITS, StarterHabit } from '../../data/habitTemplates';
import { AXIS_COLORS, COLORS } from '../../theme/colors';
import { DURATION, MOTION_EASING } from '../../theme/motion';
import { useMotionPreference } from '../../theme/MotionPreference';
import { RADII } from '../../theme/radii';
import { TYPOGRAPHY } from '../../theme/typography';
import { AnimatedCheck } from '../AnimatedCheck';
import { AppText as Text } from '../AppText';
import { AppTextInput as TextInput } from '../AppTextInput';
import { Button } from '../Button';
import { Pressable } from '../Pressable';
import { PrototypeIcon } from '../PrototypeIcon';
import { DotMatrixMark } from './DotMatrixMark';

const AREA_DESCRIPTIONS: Record<GrowthAreaKey, string> = {
  body: 'Exercise, walks, sleep, and daily energy',
  knowledge: 'Reading, practice, and focused learning',
  strategy: 'Planning, clarity, and deliberate habits',
  creativity: 'Making and creative practice',
  social: 'People and shared efforts',
};

const QUICK_TIMES = ['07:30', '13:00', '18:30', '21:30'] as const;

export function BeatHook({ onBegin }: { onBegin: () => void }) {
  return (
    <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: 28, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ ...TYPOGRAPHY.label, color: COLORS.accent }}>{COPY.onboarding.kicker}</Text>
      </View>
      <View style={{ marginTop: 'auto' }}>
        <View style={{ marginBottom: 34 }}>
          <DotMatrixMark size={7} gap={5} />
        </View>
        <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>
          {COPY.onboarding.headlineLead}{' '}
          <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic', color: COLORS.cream }}>
            {COPY.onboarding.headlineItalic}
          </Text>
        </Text>
        <Text style={{ ...TYPOGRAPHY.body, color: COLORS.muted, marginTop: 14, marginBottom: 24 }}>
          {COPY.onboarding.subline}
        </Text>
        <Button label={COPY.onboarding.ctaBegin} onPress={onBegin} />
        <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted, textAlign: 'center', marginTop: 14 }}>
          {COPY.onboarding.trust}
        </Text>
      </View>
    </View>
  );
}

export function BeatFocus({
  selectedAreas,
  onToggleArea,
  onNext,
}: {
  selectedAreas: GrowthAreaKey[];
  onToggleArea: (key: GrowthAreaKey) => void;
  onNext: () => void;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const comingSoon = GROWTH_AREAS.filter(area => area.comingSoon);

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInRight.duration(DURATION.enter).easing(MOTION_EASING)}
      style={{ flex: 1, justifyContent: 'space-between' }}
    >
      <View>
        <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted, marginBottom: 10 }}>Step 1 of 3</Text>
        <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>{COPY.onboarding.focusTitle}</Text>
        <Text style={{ ...TYPOGRAPHY.body, color: COLORS.muted, marginTop: 8, marginBottom: 24 }}>
          {COPY.onboarding.focusSub}
        </Text>

        <View style={{ borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, overflow: 'hidden' }}>
          {ACTIVE_GROWTH_AREAS.map((area, index) => {
            const selected = selectedAreas.includes(area.key);
            const dotColor = AXIS_COLORS[area.key];
            return (
              <View key={area.key}>
                {index > 0 ? <View style={{ height: 1, backgroundColor: COLORS.border, marginHorizontal: 16 }} /> : null}
                <Pressable
                  accessibilityLabel={area.label}
                  accessibilityState={{ selected }}
                  haptic="selection"
                  onPress={() => onToggleArea(area.key)}
                  style={{
                    minHeight: 74,
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                    backgroundColor: selected ? COLORS.selectedSurface : 'transparent',
                  }}
                >
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: selected ? dotColor : COLORS.border,
                    }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>
                      {area.label}
                    </Text>
                    <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 13, marginTop: 2 }}>
                      {AREA_DESCRIPTIONS[area.key]}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      borderWidth: 1.5,
                      borderColor: selected ? COLORS.cream : COLORS.border,
                      backgroundColor: selected ? COLORS.cream : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {selected ? <AnimatedCheck size={14} color={COLORS.ink} /> : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>

        {comingSoon.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted }}>Coming next</Text>
            {comingSoon.map(area => (
              <View
                key={area.key}
                accessibilityLabel={`${area.label}, coming next`}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: RADII.pill,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: COLORS.border,
                }}
              >
                <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12 }}>{area.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={{ marginTop: 28 }}>
        <Button label="Continue" onPress={onNext} disabled={selectedAreas.length === 0} />
      </View>
    </Animated.View>
  );
}

export function BeatAction({
  selectedAreas,
  habitName,
  tinyVersion,
  timeSlot,
  onPickStarter,
  onChangeName,
  onChangeTiny,
  onChangeTime,
  onNext,
}: {
  selectedAreas: GrowthAreaKey[];
  habitName: string;
  tinyVersion: string;
  timeSlot: string;
  onPickStarter: (starter: StarterHabit) => void;
  onChangeName: (value: string) => void;
  onChangeTiny: (value: string) => void;
  onChangeTime: (value: string) => void;
  onNext: () => void;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const starters = STARTER_HABITS.filter(item => selectedAreas.includes(item.domain as GrowthAreaKey));
  const list = starters.length > 0 ? starters : STARTER_HABITS;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInRight.duration(DURATION.enter).easing(MOTION_EASING)}
      style={{ flex: 1, justifyContent: 'space-between' }}
    >
      <View>
        <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted, marginBottom: 10 }}>Step 2 of 3</Text>
        <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>{COPY.onboarding.actionsTitle}</Text>
        <Text style={{ ...TYPOGRAPHY.body, color: COLORS.muted, marginTop: 8, marginBottom: 20 }}>
          {COPY.onboarding.actionsSub}
        </Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {list.map(starter => {
            const active = habitName.trim().toLowerCase() === starter.name.toLowerCase();
            return (
              <Pressable
                key={starter.name}
                accessibilityLabel={starter.name}
                accessibilityState={{ selected: active }}
                haptic="selection"
                onPress={() => onPickStarter(starter)}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 14,
                  borderRadius: RADII.pill,
                  borderWidth: 1,
                  borderColor: active ? COLORS.cream : COLORS.border,
                  backgroundColor: active ? COLORS.cream : COLORS.surface,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: active ? COLORS.ink : COLORS.text, fontFamily: active ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 13 }}>
                  {starter.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 14 }}>
          <View>
            <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted, marginBottom: 6 }}>Action</Text>
            <TextInput
              accessibilityLabel="Action name"
              value={habitName}
              onChangeText={onChangeName}
              placeholder="Morning walk"
              placeholderTextColor={COLORS.muted}
              style={{
                minHeight: 50,
                borderRadius: RADII.row,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surface,
                color: COLORS.text,
                fontFamily: 'Geist_400Regular',
                fontSize: 16,
                paddingHorizontal: 14,
              }}
            />
          </View>

          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <PrototypeIcon name="tiny" size={14} color={COLORS.accent} />
              <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted }}>Tiny fallback (low-energy days)</Text>
            </View>
            <TextInput
              accessibilityLabel="Tiny fallback"
              value={tinyVersion}
              onChangeText={onChangeTiny}
              placeholder="Put on walking shoes"
              placeholderTextColor={COLORS.muted}
              style={{
                minHeight: 50,
                borderRadius: RADII.row,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surface,
                color: COLORS.text,
                fontFamily: 'Geist_400Regular',
                fontSize: 15,
                paddingHorizontal: 14,
              }}
            />
          </View>

          <View>
            <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted, marginBottom: 8 }}>Preferred time</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {QUICK_TIMES.map(slot => {
                const selected = timeSlot === slot;
                return (
                  <Pressable
                    key={slot}
                    accessibilityLabel={`Time ${slot}`}
                    accessibilityState={{ selected }}
                    haptic="selection"
                    onPress={() => onChangeTime(slot)}
                    style={{
                      flex: 1,
                      minHeight: 46,
                      borderRadius: RADII.chip,
                      borderWidth: 1,
                      borderColor: selected ? COLORS.cream : COLORS.border,
                      backgroundColor: selected ? COLORS.selectedSurface : COLORS.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: selected ? COLORS.cream : COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 13 }}>
                      {slot}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      <View style={{ marginTop: 24 }}>
        <Button label="Preview Day 1" onPress={onNext} disabled={!habitName.trim()} />
      </View>
    </Animated.View>
  );
}

export function BeatProof({
  habitName,
  tinyVersion,
  timeSlot,
  firstWinVersion,
  submitting,
  onCompleteProof,
  onFinish,
}: {
  habitName: string;
  tinyVersion: string;
  timeSlot: string;
  firstWinVersion: 'full' | 'tiny' | null;
  submitting: boolean;
  onCompleteProof: (version: 'full' | 'tiny' | null) => void;
  onFinish: (wantsReminder: boolean) => void;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const completed = firstWinVersion !== null;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInRight.duration(DURATION.enter).easing(MOTION_EASING)}
      style={{ flex: 1, justifyContent: 'space-between' }}
    >
      <View>
        <Text style={{ ...TYPOGRAPHY.label, color: COLORS.accent, marginBottom: 10 }}>
          {completed ? 'Step 3 of 3 · Reminder' : COPY.onboarding.proofKicker}
        </Text>
        <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>
          {completed ? COPY.onboarding.reminderTitle : COPY.onboarding.proofTitle}
        </Text>
        <Text style={{ ...TYPOGRAPHY.body, color: COLORS.muted, marginTop: 8, marginBottom: 24 }}>
          {completed
            ? `One quiet nudge at ${timeSlot}. Silent on rest days.`
            : COPY.onboarding.proofSub}
        </Text>

        {/* Signature District-style cream ticket card — single focal paper element */}
        <View
          style={{
            borderRadius: RADII.hero,
            backgroundColor: COLORS.cream,
            padding: 20,
            overflow: 'hidden',
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ ...TYPOGRAPHY.label, color: COLORS.creamMuted }}>
              {completed ? (firstWinVersion === 'tiny' ? 'Logged · Tiny version' : 'Logged · Day 1') : 'Next up'}
            </Text>
            <Text style={{ ...TYPOGRAPHY.label, color: COLORS.creamMuted }}>{timeSlot}</Text>
          </View>

          <Text style={{ color: COLORS.ink, fontFamily: 'InstrumentSerif_400Regular', fontSize: 32, lineHeight: 38, marginTop: 18 }}>
            {habitName.trim() || 'Morning walk'}
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 16, marginHorizontal: -20 }}>
            <View style={{ width: 10, height: 20, borderTopRightRadius: 10, borderBottomRightRadius: 10, backgroundColor: COLORS.bg }} />
            <View style={{ flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: COLORS.creamMuted, opacity: 0.45 }} />
            <View style={{ width: 10, height: 20, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, backgroundColor: COLORS.bg }} />
          </View>

          {completed ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: COLORS.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AnimatedCheck size={16} color={COLORS.ink} />
              </View>
              <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold', fontSize: 15 }}>
                1st record added. Never resets.
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                accessibilityLabel={`Complete ${habitName}`}
                onPress={() => onCompleteProof('full')}
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: RADII.control,
                  backgroundColor: COLORS.darkButton,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <PrototypeIcon name="check" size={18} color={COLORS.cream} />
                <Text style={{ color: COLORS.cream, fontFamily: 'Geist_600SemiBold', fontSize: 15 }}>Done</Text>
              </Pressable>
              <Pressable
                accessibilityLabel={`Complete tiny version of ${habitName}`}
                onPress={() => onCompleteProof('tiny')}
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: RADII.control,
                  borderWidth: 1,
                  borderColor: COLORS.creamMuted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold', fontSize: 14 }}>Tiny version</Text>
              </Pressable>
            </View>
          )}

          {!completed && tinyVersion.trim() ? (
            <Text style={{ color: COLORS.creamMuted, fontFamily: 'InstrumentSerif_400Regular_Italic', fontSize: 16, marginTop: 12 }}>
              Tiny · {tinyVersion.trim()}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={{ marginTop: 24, gap: 10 }}>
        {completed ? (
          <>
            <Button label={COPY.onboarding.reminderYes} disabled={submitting} onPress={() => onFinish(true)} />
            <Button label={COPY.onboarding.reminderNo} secondary disabled={submitting} onPress={() => onFinish(false)} />
          </>
        ) : (
          <Button label={COPY.onboarding.proofSkip} secondary onPress={() => onFinish(false)} disabled={submitting} />
        )}
      </View>
    </Animated.View>
  );
}
