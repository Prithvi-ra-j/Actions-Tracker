import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Switch, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { addDays, localDateStr, parseLocalDate } from '../src/core/dateHelpers';
import { dimensionIdsFor } from '../src/core/dimensions';
import { actionCreatedDate, previewRecurringDates, type HabitFrequency } from '../src/core/occurrenceEngine';
import { habitsRepository, settingsRepository, HabitRecord } from '../src/db/launchRepositories';
import { loadDimensions, newPlanningId, type Dimension } from '../src/db/goalPlanning';
import { syncHabitReminders } from '../src/native/notifications';
import { Screen } from '../src/ui/Screen';
import { Button } from '../src/ui/Button';
import { Pressable } from '../src/ui/Pressable';
import { PrototypeIcon } from '../src/ui/PrototypeIcon';
import { DimensionPicker } from '../src/ui/DimensionPicker';
import { Skeleton } from '../src/ui/Skeleton';
import { COLORS } from '../src/theme/colors';
import { RADII } from '../src/theme/radii';
import { TYPOGRAPHY } from '../src/theme/typography';
import { AppText as Text } from '../src/ui/AppText';
import { AppTextInput as TextInput } from '../src/ui/AppTextInput';

const WEEKDAYS = [
  { day: 0, short: 'S', full: 'Sunday' },
  { day: 1, short: 'M', full: 'Monday' },
  { day: 2, short: 'T', full: 'Tuesday' },
  { day: 3, short: 'W', full: 'Wednesday' },
  { day: 4, short: 'T', full: 'Thursday' },
  { day: 5, short: 'F', full: 'Friday' },
  { day: 6, short: 'S', full: 'Saturday' },
];

function sameFrequency(a: HabitFrequency | undefined, b: HabitFrequency): boolean {
  const first = a ?? { type: 'daily' as const };
  if (first.type === 'daily' && b.type === 'daily') return true;
  if (first.type !== 'daily' && b.type !== 'daily') {
    const ad = [...new Set(first.days)].sort().join(',');
    const bd = [...new Set(b.days)].sort().join(',');
    return ad === bd;
  }
  return false;
}

export default function HabitCreateScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing, setExisting] = useState<HabitRecord | null>(null);
  const [name, setName] = useState('');
  const [cue, setCue] = useState('');
  const [tinyVersion, setTinyVersion] = useState('');
  const [dimensions, setDimensions] = useState<Dimension[] | null>(null);
  const [dimensionsError, setDimensionsError] = useState(false);
  const [selectedDimensions, setSelectedDimensions] = useState<string[]>([]);
  const [scheduleMode, setScheduleMode] = useState<'daily' | 'weekly' | 'once'>('daily');
  const [oneOffDate, setOneOffDate] = useState(localDateStr);
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 3, 5]);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [globalRemindersOn, setGlobalRemindersOn] = useState<boolean | null>(null);
  const [reminderTime, setReminderTime] = useState('08:00');
  const [reminderTimeError, setReminderTimeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const today = localDateStr();
  const frequency: HabitFrequency = scheduleMode === 'weekly' ? { type: 'weekly', days: selectedDays } : { type: 'daily' };
  const scheduleStart = existing ? addDays(today, 1) : today;
  const datePreview = scheduleMode === 'once'
    ? parseLocalDate(oneOffDate) && oneOffDate >= today ? [oneOffDate] : []
    : !existing || existing.status === 'active' ? previewRecurringDates(frequency, scheduleStart) : [];

  function dismiss() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/habits');
  }

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    settingsRepository.getById('remindersEnabled')
      .then(record => {
        const enabled = record?.value === true;
        setGlobalRemindersOn(enabled);
        if (!id) setReminderEnabled(enabled);
      })
      .catch(() => setGlobalRemindersOn(false));
  }, [id]);

  const refreshDimensions = useCallback(async () => {
    try {
      setDimensions(await loadDimensions());
      setDimensionsError(false);
    } catch {
      setDimensionsError(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { void refreshDimensions(); }, [refreshDimensions]));

  useEffect(() => {
    if (!id) return;
    void habitsRepository.getById(id).then(habit => {
      if (!habit) return;
      setExisting(habit);
      setName(habit.name);
      setCue(habit.cue ?? '');
      setTinyVersion(habit.tinyVersion ?? '');
      setSelectedDimensions(dimensionIdsFor(habit));
      if (habit.frequency && habit.frequency.type !== 'daily') {
        setScheduleMode('weekly');
        setSelectedDays([...new Set(habit.frequency.days)].sort());
      } else {
        setScheduleMode('daily');
      }
      setReminderEnabled(Boolean(habit.reminderEnabled && habit.reminderTime));
      setReminderTime(habit.reminderTime ?? '08:00');
    }).catch(() => setSaveError('Could not load this habit.')).finally(() => setLoading(false));
  }, [id]);

  function toggleDay(day: number) {
    setSelectedDays(current =>
      current.includes(day) ? current.filter(item => item !== day) : [...current, day].sort(),
    );
  }

  async function save() {
    if (saving) return;
    const clean = name.trim();
    if (!clean) return;
    if (scheduleMode === 'weekly' && selectedDays.length === 0) return;
    if (scheduleMode === 'once' && !datePreview.length) {
      setSaveError('Enter today or a future date in YYYY-MM-DD format.');
      return;
    }
    if (scheduleMode !== 'once' && reminderEnabled && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) {
      setReminderTimeError('Enter a valid 24-hour time, such as 08:00.');
      return;
    }
    if (id && !existing) return;
    setSaving(true);
    setSaveError('');
    setReminderTimeError(null);
    try {
      const scheduleChanged = existing && !existing.oneOffDate && !sameFrequency(existing.frequency, frequency);
      const effectiveOn = scheduleStart;
      const knownStart = existing?.scheduleChangedAt || (existing && actionCreatedDate(existing)) || today;
      const revisions = existing?.scheduleRevisions ?? [{ effectiveOn: knownStart, frequency: existing?.frequency ?? { type: 'daily' as const } }];
      const record: HabitRecord = {
        ...(existing ?? {}),
        id: existing?.id ?? newPlanningId('habit'),
        name: clean,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        createdLocalDate: existing ? existing.createdLocalDate : today,
        cue: cue.trim(),
        tinyVersion: tinyVersion.trim(),
        domain: existing?.domain ?? '',
        dimensionIds: selectedDimensions,
        status: existing?.status ?? 'active',
        frequency,
        ...(scheduleMode === 'once' ? { oneOffDate } : {}),
        ...(scheduleChanged ? { scheduleRevisions: [...revisions.filter(item => item.effectiveOn < effectiveOn), { effectiveOn, frequency }] } : {}),
        reminderEnabled: scheduleMode !== 'once' && !existing?.oneOffDate && reminderEnabled,
        reminderTime: scheduleMode !== 'once' && !existing?.oneOffDate && reminderEnabled ? reminderTime : undefined,
      };
      if (existing) await habitsRepository.update(record);
      else await habitsRepository.create(record);
      void syncHabitReminders().catch(() => undefined);
      dismiss();
    } catch {
      setSaveError('Could not save this action. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Pressable
          accessibilityLabel="Back to habits"
          hitSlop={4}
          onPress={dismiss}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12 }}
        >
          <PrototypeIcon name="back" size={18} color={COLORS.muted} />
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>
            {existing ? 'Habit' : 'Habits'}
          </Text>
        </Pressable>
      </View>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 20 }}>{existing ? 'Make it fit.' : 'Start small.'}</Text>
      {saveError ? <Text accessibilityRole="alert" style={{ color: COLORS.text }}>{saveError}</Text> : null}
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Habit name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="What will you do?"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Habit name"
        style={{
          minHeight: 48,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: COLORS.border,
          backgroundColor: COLORS.bg,
          color: COLORS.text,
          paddingHorizontal: 14,
          marginBottom: 20,
        }}
      />
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Cue (optional)</Text>
      <TextInput
        value={cue}
        onChangeText={setCue}
        placeholder="After I…"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Habit cue"
        style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 20 }}
      />
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Tiny version (optional)</Text>
      <TextInput
        value={tinyVersion}
        onChangeText={setTinyVersion}
        placeholder="Something that takes two minutes"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Tiny version"
        style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 20 }}
      />
      {dimensionsError ? (
        <View>
          <Text accessibilityRole="alert" style={{ color: COLORS.muted }}>Could not load dimensions.</Text>
          <Button label="Retry dimensions" secondary onPress={() => void refreshDimensions()} />
        </View>
      ) : dimensions && !loading ? (
        <DimensionPicker items={dimensions} selectedIds={selectedDimensions} onToggle={value => {
          setSelectedDimensions(current => current.includes(value) ? current.filter(id => id !== value) : [...current, value]);
        }} />
      ) : <Skeleton height={48} />}
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginTop: 18, marginBottom: 8 }}>{existing?.oneOffDate ? 'One-off action' : existing ? 'Schedule changes start tomorrow' : 'Schedule'}</Text>
      {!existing?.oneOffDate ? <>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: scheduleMode === 'weekly' ? 12 : 4 }}>
        {([
          { key: 'daily', label: 'Every day' },
          { key: 'weekly', label: 'Chosen days' },
          { key: 'once', label: 'Once' },
        ] as const).filter(option => !existing || option.key !== 'once').map(option => {
          const selected = scheduleMode === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityLabel={option.label}
              accessibilityState={{ selected }}
              haptic="selection"
              onPress={() => setScheduleMode(option.key)}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: RADII.pill,
                borderWidth: 1,
                borderColor: selected ? COLORS.cream : COLORS.border,
                backgroundColor: selected ? COLORS.cream : COLORS.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: selected ? COLORS.ink : COLORS.text, fontFamily: selected ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 13 }}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {scheduleMode === 'once' ? (
        <TextInput accessibilityLabel="Action date in YYYY-MM-DD format" value={oneOffDate} onChangeText={setOneOffDate} maxLength={10}
          style={{ minHeight: 48, borderRadius: RADII.control, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12 }}
        />
      ) : null}
      {scheduleMode === 'weekly' ? (
        <View style={{ marginBottom: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
            {WEEKDAYS.map(item => {
              const active = selectedDays.includes(item.day);
              return (
                <Pressable
                  key={item.day}
                  accessibilityLabel={item.full}
                  accessibilityState={{ selected: active }}
                  haptic="selection"
                  pressSize="icon"
                  onPress={() => toggleDay(item.day)}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: active ? COLORS.accent : COLORS.border,
                    backgroundColor: active ? COLORS.accent : COLORS.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: active ? COLORS.onAccent : COLORS.text, fontFamily: active ? 'Geist_600SemiBold' : 'GeistMono_500Medium', fontSize: 13 }}>
                    {item.short}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {selectedDays.length === 0 ? (
            <Text accessibilityRole="alert" style={{ color: COLORS.accent, fontSize: 12, marginTop: 6 }}>
              Choose at least one day.
            </Text>
          ) : null}
        </View>
      ) : null}
      {!loading && datePreview.length ? (
        <Text accessibilityLiveRegion="polite" style={{ ...TYPOGRAPHY.body, color: COLORS.muted, marginTop: 8 }}>
          {scheduleMode === 'once' ? 'Planned date' : 'Next scheduled dates'} · {datePreview.map(date => (
            parseLocalDate(date)!.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
          )).join(' · ')}
        </Text>
      ) : null}
      {scheduleMode !== 'once' ? <>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, paddingHorizontal: 14, paddingVertical: 12, marginTop: 16, marginBottom: 12 }}>
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Reminder for this habit</Text>
            <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>Choose a local 24-hour time</Text>
          </View>
          <Switch accessibilityLabel="Enable reminder for this habit" value={reminderEnabled} onValueChange={setReminderEnabled} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={reminderEnabled ? COLORS.cream : COLORS.disabledText} />
        </View>
        {reminderEnabled ? (
          <TextInput
            value={reminderTime}
            onChangeText={value => setReminderTime(value.slice(0, 5))}
            placeholder="08:00"
            placeholderTextColor={COLORS.muted}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            accessibilityLabel="Habit reminder time in 24-hour format"
            style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginTop: 10 }}
          />
        ) : null}
      </View>
      {reminderEnabled && globalRemindersOn === false ? (
        <Pressable
          accessibilityLabel="Open Settings to turn on habit reminders"
          onPress={() => router.push('/(tabs)/settings')}
          style={{ borderRadius: 14, borderWidth: 1, borderColor: COLORS.accentBorder, backgroundColor: COLORS.accentSoft, padding: 12, marginBottom: 12 }}
        >
          <Text style={{ color: COLORS.accent, fontFamily: 'Geist_400Regular', fontSize: 13, lineHeight: 19 }}>
            Habit reminders are currently off globally. Tap here to turn them on in Settings.
          </Text>
        </Pressable>
      ) : null}
      {reminderTimeError ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 8 }}>{reminderTimeError}</Text> : null}
      </> : null}
      </> : null}
      {loading ? <Text style={{ color: COLORS.muted, marginTop: 12 }}>Loading habit…</Text> : null}
      <View style={{ marginTop: 28 }}>
        <Button label={saving ? 'Saving…' : existing ? 'Save changes' : 'Add habit'} onPress={save} disabled={saving || !name.trim() || loading || (scheduleMode === 'weekly' && selectedDays.length === 0)} />
      </View>
    </Screen>
  );
}
