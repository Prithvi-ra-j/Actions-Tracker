import { useEffect, useState } from 'react';
import { Pressable as NativePressable, View, Switch } from 'react-native';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import {
  appMetaRepository,
  habitsRepository,
  occurrencesRepository,
  goalsRepository,
  learningsRepository,
  settingsRepository,
  axisConfigRepository,
  logsRepository,
  milestonesRepository,
  evidenceRepository,
  factsRepository,
  statSnapshotsRepository,
  lifeObjectsRepository,
  relationsRepository,
  booksRepository,
  gymSessionsRepository,
} from '../../src/db/launchRepositories';
import { cancelHabitReminders, getScheduledHabitReminders, prepareHabitReminders, syncHabitReminders } from '../../src/native/notifications';
import { Screen } from '../../src/ui/Screen';
import { Button } from '../../src/ui/Button';
import { useMotionPreference } from '../../src/theme/MotionPreference';
import { getDatabase } from '../../src/db/sqlite';
import { clearDatabaseSnapshots, createDatabaseBackup, listDatabaseSnapshots, restoreLatestDatabaseBackup } from '../../src/db/snapshots';
import { LAUNCH_STORES } from '../../src/db/schema';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import { clearAIProviderConfig } from '../../src/core/aiProvider';

export default function SettingsScreen() {
  const [haptics, setHaptics] = useState(true);
  const [reminders, setReminders] = useState(false);
  const [remindersBusy, setRemindersBusy] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { liteMotion, setLiteMotion } = useMotionPreference();
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupCount, setBackupCount] = useState(0);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [eraseArmed, setEraseArmed] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  useEffect(() => {
    settingsRepository.getById('hapticsEnabled').then(record => setHaptics(record?.value !== false));
    Promise.all([settingsRepository.getById('remindersEnabled'), getScheduledHabitReminders(), settingsRepository.getById('quietHours'), listDatabaseSnapshots()])
      .then(([record, scheduled, quiet, snapshots]) => {
        setReminders(record ? record.value === true : scheduled.length > 0);
        const hours = quiet?.value && typeof quiet.value === 'object' ? quiet.value as { start?: string; end?: string } : {};
        setQuietStart(hours.start ?? '22:00');
        setQuietEnd(hours.end ?? '07:00');
        setBackupCount(snapshots.length);
      })
      .catch(() => setReminderError('Could not load reminder settings.'));
  }, []);

  async function toggleHaptics(value: boolean) {
    setHaptics(value);
    await settingsRepository.create({ id: 'hapticsEnabled', key: 'hapticsEnabled', value });
  }

  async function toggleReminders(value: boolean) {
    setRemindersBusy(true);
    setReminderError(null);
    try {
      if (value) {
        const granted = await prepareHabitReminders();
        if (!granted) {
          setReminderError('Notification permission was not granted.');
          return;
        }
        await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value: true });
        await syncHabitReminders();
      } else {
        await cancelHabitReminders();
        await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value: false });
      }
      setReminders(value);
    } catch {
      if (value) {
        await cancelHabitReminders().catch(() => undefined);
        await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value: false }).catch(() => undefined);
      }
      setReminderError('Could not update reminders. Please try again.');
    } finally {
      setRemindersBusy(false);
    }
  }

  async function saveQuietHours(start = quietStart, end = quietEnd) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) {
      setReminderError('Use 24-hour times such as 22:00.');
      return;
    }
    try {
      setReminderError(null);
      setQuietStart(start);
      setQuietEnd(end);
      await settingsRepository.create({ id: 'quietHours', key: 'quietHours', value: { start, end } });
      await syncHabitReminders();
    } catch {
      setReminderError('Could not save quiet hours. Please try again.');
    }
  }

  async function backupNow() {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      await createDatabaseBackup(await getDatabase());
      const snapshots = await listDatabaseSnapshots();
      setBackupCount(snapshots.length);
      setBackupMessage('Backup saved on this device.');
    } catch {
      setBackupMessage('Could not create a backup. Check device storage and try again.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function restoreBackup() {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const restored = await restoreLatestDatabaseBackup(await getDatabase());
      setBackupMessage(restored ? 'Backup restored. Existing records were kept; only missing records were added.' : 'No new records were found in the latest backup.');
    } catch {
      setBackupMessage('Could not restore a backup.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function loadSampleData() {
    if (seeding || backupBusy) return;
    setSeeding(true);
    setSeedMessage(null);
    try {
      const result = await seedThirtyDaySampleData();
      setSeedMessage(`Added ${result.days} days: ${result.habits} habits, ${result.workouts} workouts, ${result.meals} meals, water, sleep, goals & notes.`);
    } catch {
      setSeedMessage('Could not load sample data. Please try again.');
    } finally {
      setSeeding(false);
    }
  }

  async function eraseEverything() {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const db = await getDatabase();
      await db.withTransactionAsync(async () => {
        for (const store of LAUNCH_STORES) await db.runAsync(`DELETE FROM ${store}`);
      });
      await cancelHabitReminders();
      await clearDatabaseSnapshots();
      await clearAIProviderConfig().catch(() => undefined);
      const exportUri = `${FileSystem.documentDirectory}actions-tracker-export.json`;
      await FileSystem.deleteAsync(exportUri, { idempotent: true }).catch(() => undefined);
      setBackupCount(0);
      setEraseArmed(false);
      setBackupMessage('All app data and local backups were erased.');
    } catch {
      setBackupMessage('Could not erase all data. Please try again.');
    } finally {
      setBackupBusy(false);
    }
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
        axisConfig: await axisConfigRepository.getAll(),
        logs: await logsRepository.getAll(),
        milestones: await milestonesRepository.getAll(),
        evidence: await evidenceRepository.getAll(),
        facts: await factsRepository.getAll(),
        statSnapshots: await statSnapshotsRepository.getAll(),
        lifeObjects: await lifeObjectsRepository.getAll(),
        relations: await relationsRepository.getAll(),
        books: await booksRepository.getAll(),
        gymSessions: await gymSessionsRepository.getAll(),
        settings: await settingsRepository.getAll(),
        appMeta: await appMetaRepository.getAll(),
      };
      const uri = `${FileSystem.documentDirectory}actions-tracker-export.json`;
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2));
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Export Actions data' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 16 }}>Settings.</Text>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Reminders</Text>
      <View style={{ minHeight: 72, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, marginBottom: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Habit reminders</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4 }}>Permission is requested when enabled</Text>
        </View>
        <Switch accessibilityLabel="Habit reminders" disabled={remindersBusy} value={reminders} onValueChange={toggleReminders} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
      </View>
      {reminderError ? <Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>{reminderError}</Text> : null}
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 16 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Quiet hours</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, lineHeight: 18, marginTop: 4, marginBottom: 10 }}>Reminders inside this window stay silent.</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>Start</Text>
            <TextInput value={quietStart} onChangeText={setQuietStart} maxLength={5} keyboardType="numbers-and-punctuation" accessibilityLabel="Quiet hours start time" placeholder="22:00" placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>End</Text>
            <TextInput value={quietEnd} onChangeText={setQuietEnd} maxLength={5} keyboardType="numbers-and-punctuation" accessibilityLabel="Quiet hours end time" placeholder="07:00" placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12 }} />
          </View>
        </View>
        <View style={{ marginTop: 10 }}><Button label="Save quiet hours" onPress={() => void saveQuietHours()} secondary /></View>
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Motion and feel</Text>
      <View style={{ minHeight: 64, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 8 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Haptics</Text>
        <Switch accessibilityLabel="Haptics" value={haptics} onValueChange={toggleHaptics} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
      </View>
      <View style={{ minHeight: 72, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, marginBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Lite motion</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4 }}>Calmer animation</Text>
        </View>
        <Switch accessibilityLabel="Lite motion" value={liteMotion} onValueChange={setLiteMotion} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Data</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 10 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>On-device backup</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12 }}>{backupCount === 0 ? 'No snapshots saved yet.' : `${backupCount} recent snapshot${backupCount === 1 ? '' : 's'} · newest kept on this device`}</Text>
        <Button label={backupBusy ? 'Working…' : 'Back up now'} onPress={() => void backupNow()} disabled={backupBusy} />
        <View style={{ marginTop: 8 }}><Button label="Restore latest backup" onPress={() => void restoreBackup()} secondary disabled={backupBusy || backupCount === 0} /></View>
        {backupMessage ? <Text accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10, lineHeight: 19 }}>{backupMessage}</Text> : null}
      </View>
      <Button label={exporting ? 'Preparing export...' : 'Export my data'} onPress={exportData} disabled={exporting} />
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>30-day sample data</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
          Populate habits, goals, learning topics, workouts, benchmarks, meals, water, sleep, and records across 30 days to explore every screen.
        </Text>
        <Button label={seeding ? 'Loading sample data…' : 'Add 30 days of sample data'} secondary onPress={() => void loadSampleData()} disabled={seeding || backupBusy} />
        {seedMessage ? <Text accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10, lineHeight: 19 }}>{seedMessage}</Text> : null}
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Erase everything</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginVertical: 8, lineHeight: 20 }}>This permanently removes local records and all automatic snapshots. Export anything you want to keep first.</Text>
        {eraseArmed ? (
          <NativePressable
            accessibilityRole="button"
            accessibilityLabel="Hold for two seconds to erase all app data and backups"
            disabled={backupBusy}
            delayLongPress={2000}
            onLongPress={() => void eraseEverything()}
            onPressOut={() => { if (!backupBusy) setEraseArmed(false); }}
            style={{ minHeight: 52, borderRadius: 26, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }}
          >
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', textAlign: 'center' }}>{backupBusy ? 'Erasing…' : 'Hold for 2 seconds to erase'}</Text>
          </NativePressable>
        ) : <Button label="Arm erase confirmation" secondary onPress={() => setEraseArmed(true)} disabled={backupBusy} />}
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Food data & licenses</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 6, lineHeight: 20 }}>
          Built-in Indian food suggestions in Body → Fuel are name-only curated entries; no nutrition values are claimed. No external food database is bundled because a redistributable license could not be verified. Enter nutrition values from package labels or your own estimates.
        </Text>
      </View>
      {__DEV__ ? (
        <View style={{ marginTop: 12 }}>
          <Button label="Open diagnostics" onPress={() => router.push('/debug')} secondary />
        </View>
      ) : null}
      <View style={{ marginTop: 16, alignItems: 'center' }}>
        <Text style={{ color: COLORS.muted }}>Actions {Constants.expoConfig?.version ?? '1.0.0'}</Text>
      </View>
    </Screen>
  );
}
