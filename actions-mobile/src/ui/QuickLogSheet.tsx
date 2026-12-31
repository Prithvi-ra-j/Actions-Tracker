import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDateStr } from '../core/dateHelpers';
import { findMatchingHabitsForQuickLog } from '../core/occurrenceEngine';
import { parseQuickLog, parseQuickLogMany, QuickLogKind } from '../core/parseQuickLog';
import { notifyActivityChanged } from '../core/dataEvents';
import { logFunnelEvent } from '../db/funnelLog';
import { habitsRepository, occurrencesRepository, HabitRecord, OccurrenceRecord } from '../db/launchRepositories';
import { newPlanningId } from '../db/goalPlanning';
import { QuickLogEntry, recordQuickLogs } from '../db/recordQuickLog';
import { successHaptic } from '../native/haptics';
import type { BodySection } from './bodySection';
import { GrowthAreaPicker } from './GrowthAreaPicker';
import { COLORS } from '../theme/colors';
import { DURATION, MOTION_EASING, SPRING } from '../theme/motion';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { AppTextInput as TextInput } from './AppTextInput';
import { Button } from './Button';
import { Pressable } from './Pressable';
import { PrototypeIcon, PrototypeIconName } from './PrototypeIcon';

const ALL_CHOICES: Record<'workout' | 'meal' | 'water' | 'sleep' | 'reading' | 'note', { kind: QuickLogKind; label: string; icon: PrototypeIconName }> = {
  workout: { kind: 'workout', label: 'Workout', icon: 'body' },
  meal: { kind: 'meal', label: 'Meal', icon: 'meal' },
  water: { kind: 'water', label: 'Water', icon: 'water' },
  sleep: { kind: 'sleep', label: 'Sleep', icon: 'sleep' },
  reading: { kind: 'reading', label: 'Learning', icon: 'learning' },
  note: { kind: 'note', label: 'Note', icon: 'note' },
};

const QUICK_ONE_TAPS: { label: string; kind: QuickLogKind; text: string; value: number; unit: string; axis: string }[] = [
  { label: '+250 ml', kind: 'water', text: 'Water', value: 250, unit: 'ml', axis: 'body' },
  { label: '+500 ml', kind: 'water', text: 'Water', value: 500, unit: 'ml', axis: 'body' },
  { label: 'Walk 20m', kind: 'walk', text: 'Walk', value: 20, unit: 'min', axis: 'body' },
  { label: 'Sleep 7.5h', kind: 'sleep', text: 'Sleep', value: 7.5, unit: 'h', axis: 'body' },
];

function contextChoices(contextTab?: string, bodySection?: BodySection) {
  if (contextTab === 'body' && bodySection === 'Fuel') return [ALL_CHOICES.meal, ALL_CHOICES.water, ALL_CHOICES.sleep, ALL_CHOICES.note];
  if (contextTab === 'body' && bodySection === 'Train') return [ALL_CHOICES.workout, ALL_CHOICES.sleep, ALL_CHOICES.water, ALL_CHOICES.note];
  if (contextTab === 'body' && bodySection === 'Records') return [ALL_CHOICES.workout, ALL_CHOICES.note, ALL_CHOICES.meal, ALL_CHOICES.sleep];
  if (contextTab === 'goals' || contextTab === 'learn') return [ALL_CHOICES.reading, ALL_CHOICES.note, ALL_CHOICES.workout, ALL_CHOICES.meal];
  return [ALL_CHOICES.workout, ALL_CHOICES.meal, ALL_CHOICES.sleep, ALL_CHOICES.note];
}

const reviewKinds: { kind: QuickLogKind; label: string }[] = [
  { kind: 'run', label: 'Run' },
  { kind: 'walk', label: 'Walk' },
  { kind: 'workout', label: 'Workout' },
  { kind: 'meal', label: 'Meal' },
  { kind: 'water', label: 'Water' },
  { kind: 'sleep', label: 'Sleep' },
  { kind: 'reading', label: 'Learning' },
  { kind: 'note', label: 'Note' },
];

function amountLabel(kind: QuickLogKind) {
  if (kind === 'water') return 'Amount (ml, optional)';
  if (kind === 'sleep') return 'Hours (optional)';
  if (kind === 'reading') return 'Pages (optional)';
  if (kind === 'run' || kind === 'walk') return 'Distance (kilometers, optional)';
  return 'Duration (minutes, optional)';
}

function amountPlaceholder(kind: QuickLogKind) {
  if (kind === 'water') return 'e.g. 500';
  if (kind === 'sleep') return 'e.g. 7.5';
  if (kind === 'reading') return 'e.g. 20';
  if (kind === 'run' || kind === 'walk') return 'e.g. 3';
  return 'e.g. 45';
}

export function QuickLogSheet({
  visible,
  onClose,
  initialKind = null,
  contextTab,
  bodySection,
}: {
  visible: boolean;
  onClose: () => void;
  initialKind?: QuickLogKind | null;
  contextTab?: string;
  bodySection?: BodySection;
}) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [input, setInput] = useState('');
  const [selectedKind, setSelectedKind] = useState<QuickLogKind | null>(null);
  const kind = selectedKind ?? (visible ? initialKind : null);
  const [text, setText] = useState('');
  const [value, setValue] = useState('');
  const [reviewUnit, setReviewUnit] = useState<string | null>(null);
  const [axis, setAxis] = useState('body');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [skipHabitLinkIds, setSkipHabitLinkIds] = useState<string[]>([]);
  const translateY = useSharedValue(0);
  const backdropOpacity = useSharedValue(0);
  const today = localDateStr();
  const parsed = parseQuickLog(input);
  const multiParsed = parseQuickLogMany(input);
  const hasMulti = multiParsed.length > 1;
  const hasNegative = /(?:^|[\s(])-\d+(?:\.\d+)?/.test(input);
  const batchNeedsUnit = hasMulti && multiParsed.some(item => item.needsUnit);
  const captureDisabled = !input.trim() || saving || hasNegative || batchNeedsUnit;
  const isCardio = kind === 'run' || kind === 'walk';
  const matchedHabitsForReview = useMemo(() => {
    if (!kind || !text.trim()) return [];
    return findMatchingHabitsForQuickLog(habits, occurrences, kind, text, today);
  }, [habits, kind, occurrences, text, today]);
  const matchedHabitForMulti = useMemo(() => {
    if (!hasMulti) return [];
    const seen = new Set<string>();
    const matches: HabitRecord[] = [];
    for (const item of multiParsed) {
      for (const habit of findMatchingHabitsForQuickLog(habits, occurrences, item.kind, item.raw, today)) {
        if (!seen.has(habit.id)) {
          seen.add(habit.id);
          matches.push(habit);
        }
      }
    }
    return matches;
  }, [habits, hasMulti, multiParsed, occurrences, today]);
  const choices = contextChoices(contextTab, bodySection);
  const matchedTileKinds = new Set<QuickLogKind>(
    !input.trim()
      ? []
      : hasMulti
        ? multiParsed
            .filter(item => item.kind !== 'note')
            .map(item => (item.kind === 'run' || item.kind === 'walk' ? 'workout' : item.kind))
        : [parsed.ambiguous ? 'note' : parsed.kind === 'run' || parsed.kind === 'walk' ? 'workout' : parsed.kind],
  );
  const matchedTileKind = !input.trim() || hasMulti
    ? null
    : parsed.ambiguous
      ? 'note'
      : parsed.kind === 'run' || parsed.kind === 'walk'
        ? 'workout'
        : parsed.kind;

  useEffect(() => {
    if (!visible) return;
    translateY.set(reduceMotion ? 0 : 42);
    backdropOpacity.set(reduceMotion ? 1 : 0);
    if (!reduceMotion) {
      translateY.set(withSpring(0, SPRING.sheet));
      backdropOpacity.set(withTiming(1, { duration: DURATION.state, easing: MOTION_EASING }));
    }
    void Promise.all([habitsRepository.getAll(), occurrencesRepository.getAll()])
      .then(([nextHabits, nextOccurrences]) => {
        setHabits(nextHabits);
        setOccurrences(nextOccurrences);
        setSkipHabitLinkIds([]);
      })
      .catch(() => undefined);
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [backdropOpacity, reduceMotion, translateY, visible]);

  function close() {
    if (saving) return;
    Keyboard.dismiss();
    setKeyboardOpen(false);
    setInput('');
    setSelectedKind(null);
    setText('');
    setValue('');
    setReviewUnit(null);
    setError('');
    setSkipHabitLinkIds([]);
    translateY.set(0);
    onClose();
  }

  const savingRef = useRef(false);
  const saveIntent = useRef<{ key: string; id: string } | null>(null);
  useEffect(() => {
    if (!visible) saveIntent.current = null;
  }, [visible]);

  async function persistLogs(entries: QuickLogEntry[], matches: HabitRecord[] = []) {
    const links = matches.flatMap(habit => {
      if (skipHabitLinkIds.includes(habit.id)) return [];
      const occurrence = occurrences.find(item => item.habitId === habit.id && item.scheduledFor.slice(0, 10) === today &&
        (item.status === 'expected' || item.status === 'unknown'));
      return occurrence ? [{ habit, occurrenceId: occurrence.id }] : [];
    });
    const key = JSON.stringify([entries, links.map(link => link.occurrenceId)]);
    if (saveIntent.current?.key !== key) saveIntent.current = { key, id: newPlanningId('quick') };
    await recordQuickLogs(entries, saveIntent.current.id, links);
  }

  function handleBack() {
    if (saving) return;
    if (kind && !initialKind) {
      setSelectedKind(null);
      setError('');
      return;
    }
    close();
  }

  function review(selected: QuickLogKind, useParsed = false) {
    setSelectedKind(selected);
    const carriedText = useParsed ? parsed.raw : input.trim();
    if (carriedText) setText(carriedText);
    else if (!text) setText('');
    if (useParsed && parsed.value !== null) {
      setValue(String(parsed.value));
      setReviewUnit(parsed.unit);
    } else if (selected !== kind) {
      setValue('');
      setReviewUnit(null);
    }
    setError('');
  }

  async function saveOneTap(preset: (typeof QUICK_ONE_TAPS)[number]) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await persistLogs([{ kind: preset.kind, text: preset.text, value: preset.value, unit: preset.unit, axis: preset.axis }]);
      await logFunnelEvent('quick_log_saved', preset.kind);
      await successHaptic();
      notifyActivityChanged();
      close();
    } catch {
      setError('Could not save. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function save() {
    if (!kind || !text.trim() || savingRef.current || (isCardio && value.trim() && !reviewUnit)) return;
    const numeric = value.trim() ? Number(value) : null;
    if (numeric !== null && (!Number.isFinite(numeric) || numeric < 0)) {
      setError('Enter a non-negative number.');
      return;
    }
    const unit = reviewUnit ?? (kind === 'water' ? 'ml' : kind === 'sleep' ? 'h' : kind === 'workout' ? 'min' : kind === 'reading' ? 'pages' : kind === 'run' || kind === 'walk' ? 'km' : null);
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await persistLogs([{ kind, text, value: numeric, unit, axis }], matchedHabitsForReview);
      await logFunnelEvent('quick_log_saved', kind);
      await successHaptic();
      notifyActivityChanged();
      setSaving(false);
      Keyboard.dismiss();
      setKeyboardOpen(false);
      setInput('');
      setSelectedKind(null);
      setText('');
      setValue('');
      setSkipHabitLinkIds([]);
      saveIntent.current = null;
      onClose();
    } catch {
      setError('Could not save. Please try again.');
      setSaving(false);
    } finally {
      savingRef.current = false;
    }
  }

  async function saveAll() {
    if (!hasMulti || batchNeedsUnit || hasNegative || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const entries = multiParsed.map(item => {
        const unit = item.unit ?? (item.kind === 'water' ? 'ml' : item.kind === 'sleep' ? 'h' : item.kind === 'workout' ? 'min' : item.kind === 'reading' ? 'pages' : item.kind === 'run' || item.kind === 'walk' ? 'km' : null);
        return { kind: item.kind, text: item.raw, value: item.value, unit, axis };
      });
      await persistLogs(entries, matchedHabitForMulti);
      await logFunnelEvent('quick_log_saved', `multi_${multiParsed.length}`);
      await successHaptic();
      notifyActivityChanged();
      setSaving(false);
      Keyboard.dismiss();
      setKeyboardOpen(false);
      setInput('');
      setSelectedKind(null);
      setText('');
      setValue('');
      setSkipHabitLinkIds([]);
      saveIntent.current = null;
      onClose();
    } catch {
      setError('Could not save all entries. Please try again.');
      setSaving(false);
    } finally {
      savingRef.current = false;
    }
  }

  const dragDismiss = Gesture.Pan()
    .activeOffsetY([6, 6])
    .onUpdate(event => {
      if (saving) return;
      const dy = event.translationY;
      translateY.set(dy > 0 ? dy : dy * 0.14);
      backdropOpacity.set(Math.max(0.15, 1 - Math.max(0, dy) / 360));
    })
    .onEnd(event => {
      if (saving) return;
      if (event.translationY > 110 || event.velocityY > 800) {
        backdropOpacity.set(withTiming(0, { duration: DURATION.navSwap }));
        translateY.set(withTiming(420, { duration: DURATION.navSwap }, finished => {
          if (finished) runOnJS(close)();
        }));
      } else {
        translateY.set(withSpring(0, SPRING.sheet));
        backdropOpacity.set(withTiming(1, { duration: DURATION.navSwap }));
      }
    });

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));
  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  const row1 = choices.slice(0, 2);
  const row2 = choices.slice(2, 4);
  const bottomPadding = keyboardOpen ? SPACE.sm : Math.max(insets.bottom, SPACE.screen);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={handleBack}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + SPACE.sm }}
        >
          <Animated.View
            style={[
              { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay },
              backdropAnimatedStyle,
            ]}
          />
          <Pressable accessibilityLabel="Close quick log" haptic={false} onPress={close} style={{ flex: 1 }}>
            <View />
          </Pressable>
          <Animated.View
            accessibilityViewIsModal
            style={[
              sheetAnimatedStyle,
              {
                backgroundColor: COLORS.surface,
                borderTopLeftRadius: RADII.sheet,
                borderTopRightRadius: RADII.sheet,
                borderWidth: 1,
                borderColor: COLORS.border,
                paddingHorizontal: SPACE.screen,
                paddingTop: SPACE.xs,
                paddingBottom: bottomPadding,
                maxHeight: keyboardOpen ? '94%' : '86%',
              },
            ]}
          >
            <GestureDetector gesture={dragDismiss}>
              <View style={{ paddingBottom: SPACE.sm, paddingTop: SPACE.xxs }}>
                <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginBottom: 12 }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8 }}>
                    {kind ? `Capture · ${kind === 'reading' ? 'learning' : kind}` : 'Capture'}
                  </Text>
                </View>
              </View>
            </GestureDetector>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {!kind ? (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6, paddingRight: 8 }}>
                    {QUICK_ONE_TAPS.map(preset => (
                      <Pressable
                        key={preset.label}
                        accessibilityLabel={`Quick log ${preset.label}`}
                        haptic="selection"
                        disabled={saving}
                        onPress={() => void saveOneTap(preset)}
                        style={{
                          minHeight: 38,
                          paddingHorizontal: 12,
                          borderRadius: RADII.pill,
                          backgroundColor: COLORS.bg,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: COLORS.cream, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>{preset.label}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <View style={{ gap: 8, marginBottom: 14 }}>
                    {[row1, row2].map((row, rowIndex) => (
                      <View key={rowIndex} style={{ flexDirection: 'row', gap: 8 }}>
                        {row.map(choice => {
                          const matched = matchedTileKinds.has(choice.kind);
                          return (
                            <Pressable
                              key={choice.kind}
                              accessibilityLabel={choice.label}
                              accessibilityState={{ selected: matched }}
                              onPress={() => review(choice.kind, !hasMulti && matchedTileKind === choice.kind && !parsed.ambiguous)}
                              style={{
                                flex: 1,
                                minHeight: keyboardOpen ? 64 : 80,
                                borderRadius: 16,
                                borderWidth: matched ? 1.5 : 1,
                                borderColor: matched ? COLORS.accent : COLORS.border,
                                backgroundColor: matched ? COLORS.selectedSurface : COLORS.surface2,
                                padding: 12,
                                justifyContent: 'space-between',
                              }}
                            >
                              <PrototypeIcon name={choice.icon} active={matched} color={matched ? COLORS.accent : COLORS.text} size={20} />
                              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{choice.label}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderRadius: 27, paddingLeft: 16, paddingRight: 4, backgroundColor: COLORS.bg }}>
                    <TextInput
                      value={input}
                      onChangeText={setInput}
                      accessibilityLabel="Quick log text"
                      placeholder="e.g. walked 30 min or drank 500 ml"
                      placeholderTextColor={COLORS.muted}
                      returnKeyType="go"
                      onSubmitEditing={() => { if (!captureDisabled) { if (hasMulti) void saveAll(); else review(parsed.kind, true); } }}
                      style={{ flex: 1, minHeight: 50, color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}
                    />
                    <Pressable
                      accessibilityLabel={hasMulti ? `Save ${multiParsed.length} items` : 'Capture entry'}
                      disabled={captureDisabled}
                      onPress={() => { if (hasMulti) void saveAll(); else review(parsed.kind, true); }}
                      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center', opacity: captureDisabled ? 0.45 : 1 }}
                    >
                      <PrototypeIcon name={hasMulti ? 'check' : 'up'} color={COLORS.ink} size={20} />
                    </Pressable>
                  </View>
                  {hasMulti ? (
                    <View style={{ marginTop: 10, gap: 6 }}>
                      <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                        {multiParsed.length} actions detected — tap check to save all:
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {multiParsed.map((item, idx) => (
                          <View key={`${item.kind}-${idx}`} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border }}>
                            <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{item.summary}</Text>
                          </View>
                        ))}
                      </View>
                      {matchedHabitForMulti.map(habit => {
                        const checked = !skipHabitLinkIds.includes(habit.id);
                        return (
                          <Pressable
                            key={habit.id}
                            accessibilityLabel={`Also complete ${habit.name}`}
                            accessibilityState={{ checked }}
                            onPress={() => setSkipHabitLinkIds(current => checked ? [...current, habit.id] : current.filter(id => id !== habit.id))}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}
                          >
                            <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: checked ? COLORS.cream : COLORS.muted, backgroundColor: checked ? COLORS.cream : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                              {checked ? <PrototypeIcon name="check" size={12} color={COLORS.ink} /> : null}
                            </View>
                            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13 }}>
                              Also complete “{habit.name}”
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 10, marginBottom: 4 }}>
                      Reads as · {parsed.summary}
                    </Text>
                  )}
                  {hasNegative ? (
                    <Text accessibilityRole="alert" style={{ color: COLORS.danger, fontSize: 12, marginTop: 4 }}>
                      Negative values are ignored — enter a positive amount.
                    </Text>
                  ) : null}
                  {error ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginTop: 6 }}>{error}</Text> : null}
                </>
              ) : (
                <>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                    Category
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6, paddingRight: 16 }}>
                    {reviewKinds.map(option => {
                      const selected = option.kind === kind;
                      return (
                        <Pressable
                          key={option.kind}
                          accessibilityLabel={`Category ${option.label}`}
                          accessibilityState={{ selected }}
                          hitSlop={2}
                          onPress={() => { if (option.kind !== kind) { setSelectedKind(option.kind); setValue(''); setReviewUnit(null); } }}
                          style={{
                            minHeight: 44,
                            paddingHorizontal: 14,
                            borderRadius: 22,
                            borderWidth: 1,
                            borderColor: selected ? COLORS.cream : COLORS.border,
                            backgroundColor: selected ? COLORS.cream : COLORS.surface2,
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: selected ? COLORS.ink : COLORS.text, fontFamily: selected ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 12 }}>
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  {kind === 'note' ? null : (
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                      Description
                    </Text>
                  )}
                  <TextInput
                    autoFocus={initialKind !== null}
                    value={text}
                    onChangeText={setText}
                    accessibilityLabel={kind === 'note' ? 'Note text' : 'Entry description'}
                    placeholder={kind === 'note' ? 'Write a note…' : 'What did you do?'}
                    placeholderTextColor={COLORS.muted}
                    multiline={kind === 'note'}
                    style={{
                      minHeight: kind === 'note' ? 88 : 50,
                      color: COLORS.text,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderRadius: 16,
                      paddingHorizontal: 14,
                      paddingVertical: kind === 'note' ? 12 : 10,
                      marginBottom: 10,
                      backgroundColor: COLORS.bg,
                      fontFamily: 'Geist_400Regular',
                      fontSize: 15,
                      textAlignVertical: kind === 'note' ? 'top' : 'center',
                    }}
                  />
                  {!['meal', 'note'].includes(kind) ? (
                    <>
                      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>
                        {isCardio ? 'Amount' : reviewUnit ? `Amount (${reviewUnit})` : amountLabel(kind)}
                      </Text>
                      <TextInput
                        value={value}
                        onChangeText={setValue}
                        accessibilityLabel={isCardio ? 'Amount' : amountLabel(kind)}
                        keyboardType="decimal-pad"
                        placeholder={isCardio ? 'Optional' : amountPlaceholder(kind)}
                        placeholderTextColor={COLORS.muted}
                        style={{
                          minHeight: 50,
                          color: COLORS.text,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          borderRadius: 16,
                          paddingHorizontal: 14,
                          marginBottom: 10,
                          backgroundColor: COLORS.bg,
                          fontFamily: 'Geist_400Regular',
                          fontSize: 15,
                        }}
                      />
                    </>
                  ) : null}
                  {isCardio ? <View style={{ marginBottom: SPACE.sm, gap: SPACE.xs }}>
                    <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted }}>Unit for this amount</Text>
                    <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                      {(['km', 'min'] as const).map(unit => (
                        <Pressable key={unit} accessibilityLabel={unit === 'km' ? 'Kilometers' : 'Minutes'} accessibilityState={{ selected: reviewUnit === unit }}
                          onPress={() => setReviewUnit(unit)} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: RADII.control, backgroundColor: reviewUnit === unit ? COLORS.cream : COLORS.surface2 }}>
                          <Text style={{ ...TYPOGRAPHY.button, color: reviewUnit === unit ? COLORS.ink : COLORS.text }}>{unit}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View> : null}
                  {kind === 'note' ? (
                    <GrowthAreaPicker label="Growth area" selected={axis} onSelect={setAxis} style={{ marginBottom: 12 }} />
                  ) : null}
                  {matchedHabitsForReview.length > 0 ? (
                    <View style={{ marginBottom: 10, gap: 4 }}>
                      {matchedHabitsForReview.map(habit => {
                        const checked = !skipHabitLinkIds.includes(habit.id);
                        return (
                          <Pressable
                            key={habit.id}
                            accessibilityLabel={`Also complete ${habit.name}`}
                            accessibilityState={{ checked }}
                            onPress={() => setSkipHabitLinkIds(current => checked ? [...current, habit.id] : current.filter(id => id !== habit.id))}
                            style={{
                              minHeight: 44,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 10,
                              paddingHorizontal: 12,
                              borderRadius: 14,
                              borderWidth: 1,
                              borderColor: checked ? COLORS.creamMuted : COLORS.border,
                              backgroundColor: COLORS.surface2,
                            }}
                          >
                            <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: checked ? COLORS.cream : COLORS.muted, backgroundColor: checked ? COLORS.cream : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                              {checked ? <PrototypeIcon name="check" size={12} color={COLORS.ink} /> : null}
                            </View>
                            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13, flex: 1 }}>
                              Also complete “{habit.name}”
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {error ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 8 }}>{error}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    <View style={{ flex: 1 }}>
                      <Button label={initialKind ? 'Cancel' : 'Back'} secondary disabled={saving} onPress={handleBack} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button label={saving ? 'Saving…' : 'Save'} disabled={saving || !text.trim() || (isCardio && Boolean(value.trim()) && !reviewUnit)} onPress={() => void save()} />
                    </View>
                  </View>
                </>
              )}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
