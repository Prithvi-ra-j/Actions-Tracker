import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { GROWTH_AREAS } from '../src/data/growthAreas';
import { habitsRepository, HabitRecord } from '../src/db/launchRepositories';
import { syncHabitReminders } from '../src/native/notifications';
import { Screen } from '../src/ui/Screen';
import { Chip } from '../src/ui/Chip';
import { Button } from '../src/ui/Button';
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
  const [reminderTime, setReminderTime] = useState('08:00');
  const [reminderTimeError, setReminderTimeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));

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
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>{existing ? 'Edit habit' : 'New habit'}</Text>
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
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Primary area</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {GROWTH_AREAS.map(area => (
          <Chip
            key={area.key}
            label={area.label}

            selected={domain === area.key}
            onPress={() => setDomain(area.key)}
          />
        ))}
      </View>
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
      {reminderTimeError ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 8 }}>{reminderTimeError}</Text> : null}
      {loading ? <Text style={{ color: COLORS.muted, marginTop: 12 }}>Loading habit…</Text> : null}
      <View style={{ marginTop: 28 }}>
        <Button label={existing ? 'Save changes' : 'Add habit'} onPress={save} disabled={!name.trim() || loading} />
      </View>
    </Screen>
  );
}
