import { useEffect, useState } from 'react';
import { Text, View, Switch } from 'react-native';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { COLORS } from '../src/theme/colors';
import { RADII } from '../src/theme/radii';
import {
  appMetaRepository,
  habitsRepository,
  occurrencesRepository,
  goalsRepository,
  learningsRepository,
  settingsRepository,
} from '../src/db/launchRepositories';
import { prepareHabitReminders, scheduleHabitReminder } from '../src/native/notifications';
import { Screen } from '../src/ui/Screen';
import { Pressable } from '../src/ui/Pressable';
import { Button } from '../src/ui/Button';

export default function SettingsScreen() {
  const [haptics, setHaptics] = useState(true);
  const [reminders, setReminders] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    settingsRepository.getById('hapticsEnabled').then(record => setHaptics(record?.value !== false));
  }, []);

  async function toggleHaptics(value: boolean) {
    setHaptics(value);
    await settingsRepository.create({ id: 'hapticsEnabled', key: 'hapticsEnabled', value });
  }

  async function toggleReminders(value: boolean) {
    if (value) {
      const granted = await prepareHabitReminders();
      if (!granted) return;
      const habits = await habitsRepository.getAll();
      for (const habit of habits.slice(0, 3)) {
        await scheduleHabitReminder(habit.name, 8, 0);
      }
    }
    setReminders(value);
  }

  async function exportData() {
    setExporting(true);
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        habits: await habitsRepository.getAll(),
        occurrences: await occurrencesRepository.getAll(),
        goals: await goalsRepository.getAll(),
        learnings: await learningsRepository.getAll(),
        settings: await settingsRepository.getAll(),
        appMeta: await appMetaRepository.getAll(),
      };
      const uri = `${FileSystem.documentDirectory}actions-tracker-export.json`;
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2));
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Export Actions Tracker data' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <Pressable
        accessibilityLabel="Back"
        onPress={() => router.back()}
        style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface, marginBottom: 12 }}
      >
        <Text style={{ color: COLORS.text, fontSize: 20 }}>‹</Text>
      </Pressable>
      <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800', marginBottom: 18 }}>Settings</Text>
      <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, overflow: 'hidden', marginBottom: 16 }}>
        <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
          <View>
            <Text style={{ color: COLORS.text, fontWeight: '700' }}>Haptics</Text>
            <Text style={{ color: COLORS.muted, marginTop: 2 }}>Touch feedback</Text>
          </View>
          <Switch value={haptics} onValueChange={toggleHaptics} />
        </View>
        <View style={{ height: 1, backgroundColor: COLORS.surface2 }} />
        <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
          <View>
            <Text style={{ color: COLORS.text, fontWeight: '700' }}>Habit reminders</Text>
            <Text style={{ color: COLORS.muted, marginTop: 2 }}>Permission is requested now</Text>
          </View>
          <Switch value={reminders} onValueChange={toggleReminders} />
        </View>
      </View>
      <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 16, marginBottom: 16 }}>
        <Text style={{ color: COLORS.text, fontWeight: '700' }}>Quiet hours</Text>
        <Text style={{ color: COLORS.muted, marginTop: 4 }}>22:00 - 07:00</Text>
      </View>
      <Button label={exporting ? 'Preparing export...' : 'Export my data'} onPress={exportData} disabled={exporting} />
      <View style={{ marginTop: 12 }}>
        <Button label="Open diagnostics" onPress={() => router.push('/debug')} secondary />
      </View>
      <View style={{ marginTop: 16, alignItems: 'center' }}>
        <Text style={{ color: COLORS.muted }}>Actions Tracker {Constants.expoConfig?.version ?? '1.0.0'}</Text>
      </View>
    </Screen>
  );
}
