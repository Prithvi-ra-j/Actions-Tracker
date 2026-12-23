import { useEffect, useState } from 'react';
import { Modal, Pressable as NativePressable, ScrollView, Share, Switch, View } from 'react-native';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { notifyActivityChanged } from '../../src/core/dataEvents';
import {
  appMetaRepository,
  auditsRepository,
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
import { Pressable } from '../../src/ui/Pressable';
import { useMotionPreference } from '../../src/theme/MotionPreference';
import { getDatabase, isUsingDemoDatabase, MAIN_DB_NAME, setActiveDatabase } from '../../src/db/sqlite';
import {
  clearDatabaseSnapshots,
  createDatabaseBackup,
  importBackupPayload,
  listDatabaseSnapshots,
  readDatabaseSnapshot,
  restoreLatestDatabaseBackup,
} from '../../src/db/snapshots';
import { BackupSummary, DatabaseSnapshot, parseBackupPayload, summarizeBackupPayload } from '../../src/db/snapshotFormat';
import { LAUNCH_STORES } from '../../src/db/schema';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import { summarizeFunnelLog } from '../../src/db/funnelLog';
import { clearAIProviderConfig } from '../../src/core/aiProvider';
import { HomeWidgetPreview } from '../../src/ui/ShareCardPreview';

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
  const [snapshotFiles, setSnapshotFiles] = useState<{ name: string; uri: string }[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{ snapshot: DatabaseSnapshot; summary: BackupSummary } | null>(null);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [eraseArmed, setEraseArmed] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [inDemoDb, setInDemoDb] = useState(isUsingDemoDatabase());
  const [widgetData, setWidgetData] = useState({
    habitName: 'Morning walk',
    completedToday: 0,
    scheduledToday: 1,
    weekCompleted: [false, false, false, false, false, false, false],
  });
  const insets = useSafeAreaInsets();

  useEffect(() => {
    settingsRepository.getById('hapticsEnabled').then(record => setHaptics(record?.value !== false));
    Promise.all([settingsRepository.getById('remindersEnabled'), getScheduledHabitReminders(), settingsRepository.getById('quietHours'), listDatabaseSnapshots()])
      .then(([record, scheduled, quiet, snapshots]) => {
        setReminders(record ? record.value === true : scheduled.length > 0);
        const hours = quiet?.value && typeof quiet.value === 'object' ? quiet.value as { start?: string; end?: string } : {};
        setQuietStart(hours.start ?? '22:00');
        setQuietEnd(hours.end ?? '07:00');
        setBackupCount(snapshots.length);
        setSnapshotFiles(snapshots);
      })
      .catch(() => setReminderError('Could not load reminder settings.'));
    Promise.all([habitsRepository.getAll(), occurrencesRepository.getAll()])
      .then(([habits, occurrences]) => {
        const today = localDateStr();
        const active = habits.filter(h => h.status === 'active');
        const todayOccs = occurrences.filter(o => o.scheduledFor === today);
        const openHabit = active.find(h => {
          const occ = todayOccs.find(o => o.habitId === h.id);
          return !occ || occ.status === 'expected' || occ.status === 'unknown';
        }) ?? active[0];
        const weekCompleted = Array.from({ length: 7 }, (_, i) => {
          const day = subtractDays(today, 6 - i);
          return occurrences.some(o => o.scheduledFor === day && o.status === 'completed');
        });
        setWidgetData({
          habitName: openHabit?.name ?? 'Add a habit',
          completedToday: todayOccs.filter(o => o.status === 'completed').length,
          scheduledToday: Math.max(active.length, todayOccs.length, 1),
          weekCompleted,
        });
      })
      .catch(() => undefined);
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
      setSnapshotFiles(snapshots);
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
    if (!__DEV__ || seeding || backupBusy) return;
    setSeeding(true);
    setSeedMessage(null);
    try {
      const result = await seedThirtyDaySampleData();
      setInDemoDb(true);
      setSeedMessage(`Opened isolated demo DB (${result.days} days: ${result.habits} habits, ${result.workouts} workouts, ${result.meals} meals). Real data and backups are untouched.`);
    } catch {
      setSeedMessage('Could not load sample data. Please try again.');
    } finally {
      setSeeding(false);
    }
  }

  async function exitDemoDatabase() {
    if (!__DEV__ || seeding || backupBusy) return;
    await setActiveDatabase(MAIN_DB_NAME);
    setInDemoDb(false);
    notifyActivityChanged();
    setSeedMessage('Returned to your real database.');
  }

  function previewImportFromText() {
    setImportError(null);
    try {
      const snapshot = parseBackupPayload(importText);
      setPendingImport({ snapshot, summary: summarizeBackupPayload(snapshot) });
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Could not read that backup.');
    }
  }

  async function previewImportFromSnapshot(uri: string) {
    setImportError(null);
    const snapshot = await readDatabaseSnapshot(uri);
    if (!snapshot) {
      setImportError('That saved snapshot could not be read.');
      return;
    }
    setPendingImport({ snapshot, summary: summarizeBackupPayload(snapshot) });
  }

  async function confirmImport() {
    if (!pendingImport || backupBusy) return;
    setBackupBusy(true);
    setImportError(null);
    setBackupMessage(null);
    try {
      await setActiveDatabase(MAIN_DB_NAME);
      setInDemoDb(false);
      await importBackupPayload(await getDatabase(), pendingImport.snapshot);
      await syncHabitReminders().catch(() => undefined);
      notifyActivityChanged();
      const snapshots = await listDatabaseSnapshots();
      setBackupCount(snapshots.length);
      setSnapshotFiles(snapshots);
      setPendingImport(null);
      setImportOpen(false);
      setImportText('');
      setBackupMessage(`Imported ${pendingImport.summary.total} records.`);
    } catch {
      setImportError('Import failed. Existing data was not replaced.');
    } finally {
      setBackupBusy(false);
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
        audits: await auditsRepository.getAll(),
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

  async function exportAnonymousSummary() {
    try {
      const summary = await summarizeFunnelLog();
      const topTabs = summary.topTabs.length > 0
        ? summary.topTabs.map(item => `${item.tab} (${item.opens})`).join(', ')
        : 'none yet';
      const message = [
        `Actions beta summary (${Constants.expoConfig?.version ?? '1.0.0'})`,
        `Active days: ${summary.activeDays}`,
        `Onboarding complete: ${summary.onboardingCompleted ? 'yes' : 'no'}`,
        `First action logged: ${summary.firstActionCompleted ? 'yes' : 'no'}`,
        `Reminders opted in: ${summary.reminderOptedIn ? 'yes' : 'no'}`,
        `Completions: ${summary.completions} (tiny: ${summary.tinyCompletions})`,
        `Quick logs: ${summary.quickLogs} | Rest days: ${summary.restDays}`,
        `Undo rate: ${summary.undoRatePct}% (${summary.undoCount})`,
        `Recaps shared: ${summary.recapsShared}`,
        `Top screens: ${topTabs}`,
        `(No habit names, notes, or personal data included.)`,
      ].join('\n');
      await Share.share({ message });
    } catch {
      setBackupMessage('Could not share summary right now.');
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
        <Switch accessibilityLabel="Habit reminders" disabled={remindersBusy} value={reminders} onValueChange={toggleReminders} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={reminders ? COLORS.cream : COLORS.disabledText} />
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
        <Switch accessibilityLabel="Haptics" value={haptics} onValueChange={toggleHaptics} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={haptics ? COLORS.cream : COLORS.disabledText} />
      </View>
      <View style={{ minHeight: 72, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, marginBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Lite motion</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4 }}>Calmer animation</Text>
        </View>
        <Switch accessibilityLabel="Lite motion" value={liteMotion} onValueChange={setLiteMotion} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={liteMotion ? COLORS.cream : COLORS.disabledText} />
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Data</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 10 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>On-device backup</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12 }}>{backupCount === 0 ? 'No daily snapshots saved yet.' : `${backupCount} daily snapshot${backupCount === 1 ? '' : 's'} · up to 7 days kept on this device`}</Text>
        <Button label={backupBusy ? 'Working…' : 'Back up now'} onPress={() => void backupNow()} disabled={backupBusy || inDemoDb} />
        <View style={{ marginTop: 8 }}><Button label="Restore latest backup" onPress={() => void restoreBackup()} secondary disabled={backupBusy || backupCount === 0 || inDemoDb} /></View>
        <View style={{ marginTop: 8 }}><Button label="Import backup JSON" onPress={() => { setImportError(null); setPendingImport(null); setImportOpen(true); }} secondary disabled={backupBusy} /></View>
        {backupMessage ? <Text accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10, lineHeight: 19 }}>{backupMessage}</Text> : null}
      </View>
      <Button label={exporting ? 'Preparing export...' : 'Export my data'} onPress={exportData} disabled={exporting} />
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Home-screen widget (preview)</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
          Live layout preview using your real Today data. Native home-screen pinning ships in the Android build.
        </Text>
        <HomeWidgetPreview {...widgetData} />
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Beta summary</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
          Share counts only — active days, top screens, and undo rate. Zero habit names, notes, or personal data leave your phone.
        </Text>
        <Button label="Share anonymous summary" secondary onPress={() => void exportAnonymousSummary()} />
      </View>
      {__DEV__ ? (
        <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>30-day sample data (dev only)</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
            Runs in a separate demo database so your real data and 7-day backups are never touched.
          </Text>
          <Button label={seeding ? 'Loading sample data…' : inDemoDb ? 'Reseed demo database' : 'Open demo database'} secondary onPress={() => void loadSampleData()} disabled={seeding || backupBusy} />
          {inDemoDb ? (
            <View style={{ marginTop: 8 }}>
              <Button label="Return to real data" onPress={() => void exitDemoDatabase()} disabled={seeding || backupBusy} />
            </View>
          ) : null}
          {seedMessage ? <Text accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10, lineHeight: 19 }}>{seedMessage}</Text> : null}
        </View>
      ) : null}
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
        ) : <Button label="Erase all data" secondary onPress={() => setEraseArmed(true)} disabled={backupBusy} />}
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
      <Modal visible={importOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!backupBusy) { setImportOpen(false); setPendingImport(null); } }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.overlay }}>
          <View style={{ backgroundColor: COLORS.surface, borderTopLeftRadius: RADII.sheet, borderTopRightRadius: RADII.sheet, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: Math.max(insets.bottom, SPACE.lg), maxHeight: '85%' }}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text }}>
                {pendingImport ? 'Confirm import' : 'Import backup'}
              </Text>
              {pendingImport ? (
                <>
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20, marginTop: 8, marginBottom: 14 }}>
                    Backup from {pendingImport.summary.createdAt.slice(0, 10)}. Importing will replace all current records in your database.
                  </Text>
                  <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 14, gap: 6, marginBottom: 16 }}>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>Habits: {pendingImport.summary.habits}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>Check-ins: {pendingImport.summary.checkIns}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>Workouts: {pendingImport.summary.workouts}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>Goals: {pendingImport.summary.goals}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>Logs: {pendingImport.summary.logs}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>Learning topics: {pendingImport.summary.learnings}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 13, marginTop: 4 }}>Total records: {pendingImport.summary.total}</Text>
                  </View>
                  {importError ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 10 }}>{importError}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Button label="Back" secondary disabled={backupBusy} onPress={() => setPendingImport(null)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button label={backupBusy ? 'Importing…' : 'Import & replace'} disabled={backupBusy} onPress={() => void confirmImport()} />
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20, marginTop: 8, marginBottom: 12 }}>
                    Paste exported JSON from your backup file, or choose one of your saved daily snapshots below.
                  </Text>
                  <TextInput
                    multiline
                    value={importText}
                    onChangeText={setImportText}
                    accessibilityLabel="Backup JSON text"
                    placeholder='{"schemaVersion":1,"exportedAt":"...","habits":[...]}'
                    placeholderTextColor={COLORS.muted}
                    textAlignVertical="top"
                    style={{ minHeight: 120, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, padding: 12, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginBottom: 12 }}
                  />
                  {importError ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 10 }}>{importError}</Text> : null}
                  <Button label="Preview pasted JSON" disabled={!importText.trim()} onPress={previewImportFromText} />
                  {snapshotFiles.length > 0 ? (
                    <View style={{ marginTop: 18 }}>
                      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Saved daily snapshots</Text>
                      <View style={{ gap: 6 }}>
                        {snapshotFiles.map(file => {
                          const label = file.name.replace(/^snapshot-/, '').replace(/\.json$/, '');
                          return (
                            <Pressable
                              key={file.name}
                              accessibilityLabel={`Preview snapshot ${label}`}
                              onPress={() => void previewImportFromSnapshot(file.uri)}
                              style={{ minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2, paddingHorizontal: 14, justifyContent: 'center' }}
                            >
                              <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>{label}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                  <View style={{ marginTop: 14 }}>
                    <Button label="Cancel" secondary onPress={() => { setImportOpen(false); setImportError(null); }} />
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
