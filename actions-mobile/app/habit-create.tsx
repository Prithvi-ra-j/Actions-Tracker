import { useEffect, useState } from 'react';
import { BackHandler, Switch, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { habitsRepository, settingsRepository, HabitRecord } from '../src/db/launchRepositories';
import { syncHabitReminders } from '../src/native/notifications';
import { Screen } from '../src/ui/Screen';
import { Button } from '../src/ui/Button';
import { Pressable } from '../src/ui/Pressable';
import { PrototypeIcon } from '../src/ui/PrototypeIcon';
import { GrowthAreaPicker } from '../src/ui/GrowthAreaPicker';
import { COLORS } from '../src/theme/colors';
import { TYPOGRAPHY } from '../src/theme/typography';
import { AppText as Text } from '../src/ui/AppText';
import { AppTextInput as TextInput } from '../src/ui/AppTextInput';

export default function HabitCreateScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing, setExisting] = useState<HabitRecord | null>(null);
  const [name, setName] = useState('');
  const [cue, setCue] = useState('');
  const [tinyVersion, setTinyVersion] = useState('');
  const [domain, setDomain] = useState('body');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [globalRemindersOn, setGlobalRemindersOn] = useState<boolean | null>(null);
  const [reminderTime, setReminderTime] = useState('08:00');
  const [reminderTimeError, setReminderTimeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));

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
      .then(record => setGlobalRemindersOn(record?.value === true))
      .catch(() => setGlobalRemindersOn(false));
  }, []);

  useEffect(() => {
    if (!id) return;
    void habitsRepository.getById(id).then(habit => {
      if (!habit) return;
      setExisting(habit);
      setName(habit.name);
      setCue(habit.cue ?? '');
      setTinyVersion(habit.tinyVersion ?? '');
      setDomain(habit.domain);
      setReminderEnabled(habit.reminderEnabled !== false);
      setReminderTime(habit.reminderTime ?? '08:00');
    }).finally(() => setLoading(false));
  }, [id]);

  async function save() {
    const clean = name.trim();
    if (!clean) return;
    if (reminderEnabled && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) {
      setReminderTimeError('Enter a valid 24-hour time, such as 08:00.');
      return;
    }
    if (id && !existing) return;
    setReminderTimeError(null);
    const record: HabitRecord = {
      ...(existing ?? {}),
      id: existing?.id ?? `habit_${Date.now()}`,
      name: clean,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      cue: cue.trim(),
      tinyVersion: tinyVersion.trim(),
      domain: domain as never,
      status: existing?.status ?? 'active',
      frequency: existing?.frequency ?? { type: 'daily' },
      reminderEnabled,
      reminderTime: reminderEnabled ? reminderTime : existing?.reminderTime ?? reminderTime,
    };
    if (existing) await habitsRepository.update(record);
    else await habitsRepository.create(record);
    void syncHabitReminders().catch(() => undefined);
    router.back();
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Pressable
          accessibilityLabel="Back"
          hitSlop={4}
          onPress={dismiss}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12 }}
        >
          <PrototypeIcon name="back" size={18} color={COLORS.muted} />
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>
            {existing ? 'Edit habit' : 'New habit'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Close"
          pressSize="icon"
          hitSlop={2}
          onPress={dismiss}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <PrototypeIcon name="close" size={16} color={COLORS.muted} />
        </Pressable>
      </View>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 20 }}>{existing ? 'Make it fit.' : 'Start small.'}</Text>
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Habit name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="What will you do?"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Habit name"
        style={{
          minHeight: 48,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: COLORS.surface2,
          backgroundColor: COLORS.surface,
          color: COLORS.text,
          paddingHorizontal: 14,
          marginBottom: 20,
        }}
      />
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Cue</Text>
      <TextInput
        value={cue}
        onChangeText={setCue}
        placeholder="After I..."
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Habit cue"
        style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 20 }}
      />
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Tiny version</Text>
      <TextInput
        value={tinyVersion}
        onChangeText={setTinyVersion}
        placeholder="Something that takes two minutes"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Tiny version"
        style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 20 }}
      />
      <GrowthAreaPicker label="Growth area" selected={domain} onSelect={setDomain} style={{ marginBottom: 4 }} />
      <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Reminder for this habit</Text>
          <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>Choose a local time</Text>
        </View>
        <Switch accessibilityLabel="Enable reminder for this habit" value={reminderEnabled} onValueChange={setReminderEnabled} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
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
          style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.surface2, backgroundColor: COLORS.surface, color: COLORS.text, paddingHorizontal: 14, marginBottom: 12 }}
        />
      ) : null}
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
      {loading ? <Text style={{ color: COLORS.muted, marginTop: 12 }}>Loading habit…</Text> : null}
      <View style={{ marginTop: 28 }}>
        <Button label={existing ? 'Save changes' : 'Add habit'} onPress={save} disabled={!name.trim() || loading} />
      </View>
    </Screen>
  );
}
