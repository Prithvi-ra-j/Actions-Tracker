import { View } from 'react-native';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { COPY } from '../../copy';
import { ACTIVE_GROWTH_AREAS, GrowthAreaKey } from '../../data/growthAreas';
import { STARTER_HABITS, StarterHabit } from '../../data/habitTemplates';
import { AXIS_COLORS, COLORS } from '../../theme/colors';
import { DURATION, MOTION_EASING } from '../../theme/motion';
import { RADII } from '../../theme/radii';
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
  // FUTURE USE (hidden — undecided whether to add Creation / Connection yet; not dead code):
  // creativity: 'Making and creative practice',
  // social: 'People and shared efforts',
};

const QUICK_TIMES = ['07:30', '13:00', '18:30', '21:30'] as const;

export function BeatHook({ onBegin }: { onBegin: () => void }) {
  return (
    <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: 28, paddingBottom: 12 }}>
      <View style={{ marginTop: 'auto' }}>
        <View style={{ marginBottom: 34 }}>
          <DotMatrixMark size={7} gap={5} />
        </View>
        <Text accessibilityRole="header" variant="display">{COPY.onboarding.headline}</Text>
        <Text variant="bodyLarge" style={{ color: COLORS.muted, marginTop: 14, marginBottom: 24 }}>
          {COPY.onboarding.subline}
        </Text>
        <Button label={COPY.onboarding.ctaBegin} onPress={onBegin} />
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
  const reduceMotion = useReducedMotion();

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInRight.duration(DURATION.enter).easing(MOTION_EASING)}
      style={{ flex: 1, justifyContent: 'space-between' }}
    >
      <View>
        <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 10 }}>Step 1 of 3</Text>
        <Text variant="display" style={{ color: COLORS.text }}>{COPY.onboarding.focusTitle}</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 8, marginBottom: 24 }}>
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
                    <Text variant="itemTitle" style={{ color: COLORS.text }}>
                      {area.label}
                    </Text>
                    <Text variant="bodySmall" style={{ color: COLORS.muted, marginTop: 2 }}>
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
  const reduceMotion = useReducedMotion();
  const starters = STARTER_HABITS.filter(item => selectedAreas.includes(item.domain as GrowthAreaKey));
  const list = starters.length > 0 ? starters : STARTER_HABITS;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInRight.duration(DURATION.enter).easing(MOTION_EASING)}
      style={{ flex: 1, justifyContent: 'space-between' }}
    >
      <View>
        <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 10 }}>Step 2 of 3</Text>
        <Text variant="display" style={{ color: COLORS.text }}>{COPY.onboarding.actionsTitle}</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 8, marginBottom: 20 }}>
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
                <Text variant="chip" style={{ color: active ? COLORS.ink : COLORS.text }}>
                  {starter.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 14 }}>
          <View>
            <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 6 }}>Action</Text>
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
                paddingHorizontal: 14,
              }}
            />
          </View>

          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <PrototypeIcon name="tiny" size={14} color={COLORS.accent} />
              <Text variant="caption" style={{ color: COLORS.muted }}>Tiny fallback (low-energy days)</Text>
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
                paddingHorizontal: 14,
              }}
            />
          </View>

          <View>
            <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 8 }}>Preferred time</Text>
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
                    <Text variant="caption" style={{ color: selected ? COLORS.cream : COLORS.muted }}>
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
  const reduceMotion = useReducedMotion();
  const completed = firstWinVersion !== null;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInRight.duration(DURATION.enter).easing(MOTION_EASING)}
      style={{ flex: 1, justifyContent: 'space-between' }}
    >
      <View>
        <Text variant="caption" style={{ color: COLORS.accent, marginBottom: 10 }}>
          {completed ? 'Step 3 of 3 · Reminder' : COPY.onboarding.proofKicker}
        </Text>
        <Text variant="display" style={{ color: COLORS.text }}>
          {completed ? COPY.onboarding.reminderTitle : COPY.onboarding.proofTitle}
        </Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 8, marginBottom: 24 }}>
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
            <Text variant="caption" style={{ color: COLORS.creamMuted }}>
              {completed ? (firstWinVersion === 'tiny' ? 'Logged · Tiny version' : 'Logged · Day 1') : 'Next up'}
            </Text>
            <Text variant="caption" style={{ color: COLORS.creamMuted }}>{timeSlot}</Text>
          </View>

          <Text variant="displayCompact" style={{ color: COLORS.ink, marginTop: 18 }}>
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
              <Text variant="itemTitle" style={{ color: COLORS.ink }}>
                Your first action is logged.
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
                <Text variant="itemTitle" style={{ color: COLORS.cream }}>Done</Text>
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
                <Text variant="itemTitle" style={{ color: COLORS.ink }}>Tiny version</Text>
              </Pressable>
            </View>
          )}

          {!completed && tinyVersion.trim() ? (
            <Text variant="bodyLarge" style={{ color: COLORS.creamMuted, marginTop: 12 }}>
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
