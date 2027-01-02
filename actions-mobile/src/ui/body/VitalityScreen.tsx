import { useEffect, useState } from 'react';
import { Keyboard, Modal, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../../theme/colors';
import { DURATION, MOTION_EASING } from '../../theme/motion';
import { RADII } from '../../theme/radii';
import { dockHeight, SPACE } from '../../theme/spacing';
import { AppText as Text } from '../AppText';
import { addDays, localDateStr } from '../../core/dateHelpers';
import { formatBodyDate, normalizeExerciseEntry } from '../../db/bodyTracking';
import { Button } from '../Button';
import { Pressable } from '../Pressable';
import { PrototypeIcon } from '../PrototypeIcon';
import { Screen } from '../Screen';
import { BodySection, setBodySection, useBodySection } from '../bodySection';
import { ExerciseInfoModal } from '../ExerciseInfoModal';
import { RestTimerRing } from '../RestTimerRing';
import { Toast } from '../Toast';
import { formatCompactExerciseSummary } from '../../core/bodyVolume';
import { cardStyle, formatClock, labelStyle } from './shared';
import { TrainView } from './TrainView';
import { FuelView } from './FuelView';
import { RecordsView } from './RecordsView';
import { useVitality } from './useVitality';
import { type DatabaseContext } from '../../db/sqlite';
import { useDatabaseContext } from '../useDatabaseContext';

export default function VitalityScreen() {
  const tab = useBodySection();
  const context = useDatabaseContext();
  return <VitalityContent key={`${context.generation}:${tab}`} context={context} tab={tab} />;
}

function VitalityContent({ tab, context }: { tab: BodySection; context: DatabaseContext }) {
  const { chrome, train, fuel, records } = useVitality(tab, context);
  const { width, fontScale } = useWindowDimensions();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  const [timerHeight, setTimerHeight] = useState(0);
  const {
    activeGuide, activeSince, clockNow, date, discardDialogOpen, discardWorkoutState, error,
    hasActiveWorkout, insets, load, loading, notice, reduceMotion, restPausedSeconds, restSecondsLeft,
    scrollRef, selectedLiftHistory, sessions, setActiveGuide, setDate, setDiscardDialogOpen, setNotice,
    setRestPausedSeconds, setRestUntil, setSelectedLiftHistory,
  } = chrome;
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const showTimer = hasActiveWorkout && !keyboardVisible;
  const timerBottom = insets.bottom + dockHeight(width, fontScale) + SPACE.md;
  const timerClearance = showTimer ? timerHeight + SPACE.md : 0;
  const heading = <Text variant="screenTitle" accessibilityRole="header" style={{ color: COLORS.text, marginTop: 4, marginBottom: 14 }}>
    {tab}
  </Text>;
  const feedback = <>
    {error ? <View style={{ ...cardStyle, borderColor: COLORS.accent }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>{error}</Text><Button label="Retry" secondary onPress={() => void load()} /></View> : null}
    {notice ? <Text accessibilityRole="text" style={{ color: COLORS.muted, marginBottom: 12 }}>{notice}</Text> : null}
    {loading ? <View style={{ ...cardStyle, height: 72 }} /> : null}
  </>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
    <Screen transitionKey={tab} scrollRef={scrollRef} scroll={tab !== 'Records'} additionalBottomPadding={tab === 'Records' ? 0 : timerClearance}>
      {tab === 'Records' && !loading && !error ? null : heading}

      {tab !== 'Records' ? (
        <View style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Pressable accessibilityLabel="Previous day" onPress={() => setDate(current => addDays(current, -1))} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: COLORS.surface2 }}>
              <PrototypeIcon name="back" size={20} color={COLORS.text} />
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text variant="itemTitle" style={{ color: COLORS.text }}>{formatBodyDate(date)}</Text>
            </View>
            <Pressable accessibilityLabel="Next day" onPress={() => setDate(current => addDays(current, 1))} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: COLORS.surface2 }}>
              <PrototypeIcon name="forward" size={20} color={COLORS.text} />
            </Pressable>
          </View>
          {date !== localDateStr() ? (
            <View style={{ alignItems: 'center', marginTop: 8 }}>
              <Pressable hitSlop={2} onPress={() => setDate(localDateStr())} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: 'center' }}>
                <Text variant="chip" style={{ color: COLORS.text }}>Jump to today’s date</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {tab === 'Records' && !loading && !error ? null : feedback}

      {tab === 'Train' ? <TrainView {...train} /> : null}

      {tab === 'Fuel' ? <FuelView {...fuel} /> : null}

      {tab === 'Records' && !loading && !error ? <RecordsView {...records} additionalBottomPadding={timerClearance} header={<>{heading}{feedback}</>} /> : null}
    </Screen>
    {showTimer ? (
      <>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: timerBottom + timerHeight + SPACE.md }}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="timerBarFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={COLORS.bg} stopOpacity="0" />
                <Stop offset="0.35" stopColor={COLORS.bg} stopOpacity="0.92" />
                <Stop offset="1" stopColor={COLORS.bg} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#timerBarFade)" />
          </Svg>
        </View>
        <View onLayout={event => setTimerHeight(event.nativeEvent.layout.height)}
          style={{
            position: 'absolute',
            left: 12,
            right: 12,
            bottom: timerBottom,
            borderRadius: 18,
            backgroundColor: COLORS.surface2,
            borderWidth: 1,
            borderColor: restSecondsLeft > 0 ? COLORS.accent : COLORS.border,
            paddingHorizontal: 14,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            shadowColor: COLORS.shadow,
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.45,
            shadowRadius: 12,
            elevation: 12,
          }}
        >
        <Pressable
          accessibilityLabel={tab === 'Train' ? 'Active workout timer' : 'Resume active workout'}
          disabled={tab === 'Train'}
          haptic={tab !== 'Train'}
          onPress={() => setBodySection('Train')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 }}
        >
          {restSecondsLeft > 0 ? (
            <RestTimerRing progress={Math.min(1, restSecondsLeft / 90)} size={28} />
          ) : null}
          <View>
            <Text variant="chip" style={{ color: COLORS.muted }}>
              {restSecondsLeft > 0 ? (restPausedSeconds !== null ? 'Rest paused' : 'Resting') : (tab === 'Train' ? 'Workout' : 'Resume workout')}
            </Text>
            <Text variant="mono" style={{ color: restSecondsLeft > 0 ? COLORS.accent : COLORS.text, fontVariant: ['tabular-nums'] }}>
              {restSecondsLeft > 0
                ? formatClock(restSecondsLeft)
                : formatClock(Math.max(0, Math.floor((clockNow - (activeSince ?? clockNow)) / 1000)))}
            </Text>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {restSecondsLeft > 0 ? (
            <>
              <Pressable
                accessibilityLabel={restPausedSeconds !== null ? 'Resume rest timer' : 'Pause rest timer'}
                onPress={() => {
                  if (restPausedSeconds !== null) {
                    setRestUntil(Date.now() + restPausedSeconds * 1000);
                    setRestPausedSeconds(null);
                  } else {
                    setRestPausedSeconds(restSecondsLeft);
                    setRestUntil(null);
                  }
                }}
                hitSlop={2}
                style={{ minHeight: 42, paddingHorizontal: 10, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
              >
                <Text variant="chip" style={{ color: COLORS.text }}>
                  {restPausedSeconds !== null ? 'Resume' : 'Pause'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Add 30 seconds to rest timer"
                onPress={() => {
                  if (restPausedSeconds !== null) {
                    setRestPausedSeconds(current => (current ?? 0) + 30);
                  } else {
                    setRestUntil(current => Math.max(current ?? Date.now(), Date.now()) + 30000);
                  }
                }}
                hitSlop={2}
                style={{ minHeight: 42, paddingHorizontal: 10, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
              >
                <Text variant="caption" style={{ color: COLORS.text }}>+30s</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Skip rest timer"
                onPress={() => { setRestUntil(null); setRestPausedSeconds(null); }}
                hitSlop={2}
                style={{ minHeight: 42, paddingHorizontal: 12, borderRadius: 21, backgroundColor: COLORS.accent, justifyContent: 'center' }}
              >
                <Text variant="chip" style={{ color: COLORS.onAccent }}>Skip</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityLabel="Start 90 second rest"
              onPress={() => { setRestPausedSeconds(null); setRestUntil(Date.now() + 90000); }}
              hitSlop={2}
              style={{ minHeight: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
            >
              <Text variant="chip" style={{ color: COLORS.text }}>90s rest</Text>
            </Pressable>
          )}
        </View>
      </View>
      </>
    ) : null}
    <Modal visible={discardDialogOpen} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={() => setDiscardDialogOpen(false)}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}
        />
        <Pressable accessibilityLabel="Keep editing workout" haptic={false} onPress={() => setDiscardDialogOpen(false)} style={{ flex: 1 }}>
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
            paddingTop: SPACE.lg,
            paddingBottom: Math.max(insets.bottom, SPACE.lg),
          }}
        >
          <Text variant="title" style={{ color: COLORS.text }}>Discard workout?</Text>
          <Text variant="body" style={{ color: COLORS.muted, marginTop: 8, marginBottom: 20 }}>
            Your active timer and any logged sets will be discarded.
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button label="Keep going" secondary onPress={() => setDiscardDialogOpen(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Discard"
                onPress={() => {
                  setDiscardDialogOpen(false);
                  discardWorkoutState();
                }}
                style={{ backgroundColor: COLORS.danger }}
                textStyle={{ color: COLORS.onAccent }}
              />
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
    <ExerciseInfoModal guide={activeGuide} onClose={() => setActiveGuide(null)} />
    <Modal visible={selectedLiftHistory !== null} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={() => setSelectedLiftHistory(null)}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}
        />
        <Pressable accessibilityLabel="Close lift history" haptic={false} onPress={() => setSelectedLiftHistory(null)} style={{ flex: 1 }}>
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
            maxHeight: '78%',
          }}
        >
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={labelStyle}>Lift history</Text>
              <Text variant="title" style={{ color: COLORS.text, marginTop: 4 }}>{selectedLiftHistory ?? ''}</Text>
            </View>
            <Pressable accessibilityLabel="Close lift history" onPress={() => setSelectedLiftHistory(null)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <PrototypeIcon name="close" size={16} color={COLORS.muted} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {selectedLiftHistory ? sessions
              .filter(session => session.exercises.some(ex => normalizeExerciseEntry(ex).name.trim().toLowerCase() === selectedLiftHistory.trim().toLowerCase()))
              .slice(0, 12)
              .map(session => {
                const match = session.exercises.map(ex => normalizeExerciseEntry(ex)).find(ex => ex.name.trim().toLowerCase() === selectedLiftHistory.trim().toLowerCase());
                if (!match) return null;
                const sets = (match.setRows ?? []).filter(set => set.weight > 0 || set.reps > 0);
                const topSet = sets.reduce<{ weight: number; reps: number; e1rm: number }>((best, set) => {
                  const e1rm = set.reps > 1 ? set.weight * (1 + set.reps / 30) : set.weight;
                  return e1rm > best.e1rm ? { weight: set.weight, reps: set.reps, e1rm } : best;
                }, { weight: match.weight, reps: match.reps, e1rm: match.reps > 1 ? match.weight * (1 + match.reps / 30) : match.weight });
                return (
                  <View key={session.id} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text variant="itemTitle" style={{ color: COLORS.text }}>{formatBodyDate(session.date)}</Text>
                      {topSet.weight > 0 ? (
                        <Text variant="dataLabel" style={{ color: COLORS.accent, fontVariant: ['tabular-nums'] }}>
                          Est. 1RM {Math.round(topSet.e1rm)} kg
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="caption" style={{ color: COLORS.muted, marginTop: 4 }}>
                      {sets.length > 0
                        ? sets.map(set => `${set.weight > 0 ? `${set.weight} kg` : 'BW'} × ${set.reps || 0}`).join('  ·  ')
                        : formatCompactExerciseSummary(match)}
                    </Text>
                  </View>
                );
              }) : null}
            <Text variant="caption" style={{ color: COLORS.muted, marginTop: 8 }}>
              Est. 1RM uses the Epley formula: weight × (1 + reps / 30).
            </Text>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
    {notice ? <Toast toastKey={notice} message={notice} onDismiss={() => setNotice(null)} /> : null}
    </View>
  );
}
