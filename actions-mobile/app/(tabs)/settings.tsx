import { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, Share, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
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
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Pressable } from '../../src/ui/Pressable';
import { Toggle } from '../../src/ui/Toggle';
import { LAST_CRASH_KEY } from '../../src/ui/ErrorBoundary';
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
import { computeTodayMetrics } from '../../src/core/activityMetrics';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import { summarizeFunnelLog } from '../../src/db/funnelLog';
import { summarizeFlightLog } from '../../src/core/flightRecorder';
import { shareDiagnosticBundle, wipeFlightLog } from '../../src/db/flightRecorderStorage';
import { HomeWidgetPreview } from '../../src/ui/ShareCardPreview';

export default function SettingsScreen() {
  const [haptics, setHaptics] = useState(true);
  const [reminders, setReminders] = useState(false);
  const [remindersBusy, setRemindersBusy] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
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
  const [quietError, setQuietError] = useState<string | null>(null);
  const [lastCrash, setLastCrash] = useState<Record<string, unknown> | null>(null);
  const [flightStats, setFlightStats] = useState(() => summarizeFlightLog());
  const [eraseArmed, setEraseArmed] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [inDemoDb, setInDemoDb] = useState(isUsingDemoDatabase());
  const { liteMotion, setLiteMotion } = useMotionPreference();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const buildNumber = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
  const [widgetData, setWidgetData] = useState({
    habitName: 'Morning walk',
    completedToday: 0,
    scheduledToday: 1,
    weekCompleted: [false, false, false, false, false, false, false],
  });
  const insets = useSafeAreaInsets();

  useFocusEffect(useCallback(() => {
    setFlightStats(summarizeFlightLog());
  }, []));

  useEffect(() => {
    settingsRepository.getById('hapticsEnabled').then(record => setHaptics(record?.value !== false));
    Promise.all([settingsRepository.getById('remindersEnabled'), getScheduledHabitReminders(), settingsRepository.getById('quietHours'), listDatabaseSnapshots(), settingsRepository.getById(LAST_CRASH_KEY)])
      .then(([record, scheduled, quiet, snapshots, crash]) => {
        setReminders(record ? record.value === true : scheduled.length > 0);
        const hours = quiet?.value && typeof quiet.value === 'object' ? quiet.value as { start?: string; end?: string } : {};
        setQuietStart(hours.start ?? '22:00');
        setQuietEnd(hours.end ?? '07:00');
        setBackupCount(snapshots.length);
        setSnapshotFiles(snapshots);
        setLastCrash(crash?.value && typeof crash.value === 'object' ? crash.value as Record<string, unknown> : null);
      })
      .catch(() => setReminderError('Could not load reminder settings.'));
    Promise.all([habitsRepository.getAll(), occurrencesRepository.getAll()])
      .then(([habits, occurrences]) => {
        const today = localDateStr();
        const metrics = computeTodayMetrics(habits, occurrences, today);
        const weekCompleted = Array.from({ length: 7 }, (_, i) => {
          const day = subtractDays(today, 6 - i);
          return occurrences.some(o => o.scheduledFor === day && o.status === 'completed');
        });
        setWidgetData({
          habitName: metrics.nextHabit?.name ?? (metrics.allDone ? 'All done' : 'Add a habit'),
          completedToday: metrics.completedCount,
          scheduledToday: metrics.scheduledCount,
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
      setQuietError('Use 24-hour times such as 22:00.');
      return;
    }
    try {
      setQuietError(null);
      setReminderError(null);
      setQuietStart(start);
      setQuietEnd(end);
      await settingsRepository.create({ id: 'quietHours', key: 'quietHours', value: { start, end } });
      await syncHabitReminders();
    } catch {
      setQuietError('Could not save quiet hours. Please try again.');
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
      const exportUri = `${FileSystem.documentDirectory}actions-tracker-export.json`;
      await FileSystem.deleteAsync(exportUri, { idempotent: true }).catch(() => undefined);
      setBackupCount(0);
      setSnapshotFiles([]);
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

  async function shareLastCrash() {
    if (!lastCrash) return;
    try {
      const message = [
        `Actions last error report`,
        `At: ${String(lastCrash.at ?? '')}`,
        `Version: ${String(lastCrash.version ?? `${appVersion} (${buildNumber})`)}`,
        `Platform: ${String(lastCrash.platform ?? `${Platform.OS} ${String(Platform.Version)}`)}`,
        `Error: ${String(lastCrash.message ?? 'Unknown error')}`,
        String(lastCrash.stack ?? ''),
      ].filter(Boolean).join('\n');
      await Share.share({ message });
    } catch {
      setBackupMessage('Could not open the share sheet right now.');
    }
  }

  async function clearLastCrash() {
    await settingsRepository.delete(LAST_CRASH_KEY).catch(() => undefined);
    setLastCrash(null);
  }

  async function sendBugReport() {
    try {
      const message = [
        `Actions feedback / bug report`,
        `Version: ${appVersion} (build ${buildNumber})`,
        `Platform: ${Platform.OS} ${String(Platform.Version)}`,
        `Demo mode: ${inDemoDb ? 'yes' : 'no'}`,
        ``,
        `What happened:`,
        ``,
        `Steps to reproduce:`,
      ].join('\n');
      await Share.share({ message });
    } catch {
      setBackupMessage('Could not open the share sheet right now.');
    }
  }

  async function exportDiagnosticJson() {
    try {
      await shareDiagnosticBundle({ demoMode: inDemoDb });
      setFlightStats(summarizeFlightLog());
    } catch {
      setBackupMessage('Could not export diagnostic report right now.');
    }
  }

  async function clearDiagnosticLog() {
    await wipeFlightLog();
    setFlightStats(summarizeFlightLog());
    setBackupMessage('Diagnostic log cleared.');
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
        <Toggle accessibilityLabel="Habit reminders" disabled={remindersBusy} value={reminders} onValueChange={toggleReminders} />
      </View>
      {reminderError ? <Text accessibilityRole="alert" style={{ color: COLORS.danger, marginBottom: 8 }}>{reminderError}</Text> : null}
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 16 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Quiet hours</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, lineHeight: 18, marginTop: 4, marginBottom: 10 }}>Reminders inside this window stay silent.</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>Start</Text>
            <TextInput value={quietStart} onChangeText={value => { setQuietStart(value); if (quietError) setQuietError(null); }} maxLength={5} keyboardType="numbers-and-punctuation" accessibilityLabel="Quiet hours start time" placeholder="22:00" placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: quietError ? COLORS.danger : COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 6 }}>End</Text>
            <TextInput value={quietEnd} onChangeText={value => { setQuietEnd(value); if (quietError) setQuietError(null); }} maxLength={5} keyboardType="numbers-and-punctuation" accessibilityLabel="Quiet hours end time" placeholder="07:00" placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: quietError ? COLORS.danger : COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12 }} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {([
            ['22:00', '07:00'],
            ['23:00', '07:00'],
            ['21:30', '06:30'],
            ['00:00', '08:00'],
          ] as const).map(([start, end]) => {
            const active = quietStart === start && quietEnd === end;
            return (
              <Pressable
                key={`${start}-${end}`}
                accessibilityLabel={`Set quiet hours ${start} to ${end}`}
                accessibilityState={{ selected: active }}
                haptic="selection"
                onPress={() => void saveQuietHours(start, end)}
                style={{
                  minHeight: 36,
                  paddingHorizontal: 10,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: active ? COLORS.cream : COLORS.border,
                  backgroundColor: active ? COLORS.selectedSurface : COLORS.surface2,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: active ? COLORS.cream : COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11, fontVariant: ['tabular-nums'] }}>
                  {start}–{end}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ minHeight: 20, marginTop: 6, justifyContent: 'center' }}>
          {quietError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: COLORS.danger, fontSize: 12 }}>{quietError}</Text> : null}
        </View>
        <View style={{ marginTop: 6 }}><Button label="Save quiet hours" onPress={() => void saveQuietHours()} secondary /></View>
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Feel</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, paddingHorizontal: 14, marginBottom: 16 }}>
        <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Haptics</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 2 }}>Subtle ticks on taps and wins</Text>
          </View>
          <Toggle accessibilityLabel="Haptics" value={haptics} onValueChange={toggleHaptics} />
        </View>
        <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Lite motion</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 2 }}>Reduces springs & transitions inside Actions</Text>
          </View>
          <Toggle accessibilityLabel="Lite motion" value={liteMotion} onValueChange={setLiteMotion} />
        </View>
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Data</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 10 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>On-device backup</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12 }}>{inDemoDb ? 'Disabled in demo mode. Switch back to your real database to back up.' : backupCount === 0 ? 'No daily snapshots saved yet.' : `${backupCount} daily snapshot${backupCount === 1 ? '' : 's'} · up to 7 days kept on this\u00A0device`}</Text>
        <Button label={backupBusy ? 'Working…' : 'Back up now'} onPress={() => void backupNow()} disabled={backupBusy || inDemoDb} />
        <View style={{ marginTop: 8 }}><Button label="Restore latest backup" onPress={() => void restoreBackup()} secondary disabled={backupBusy || backupCount === 0 || inDemoDb} /></View>
        <View style={{ marginTop: 8 }}><Button label="Import backup JSON" onPress={() => { setImportError(null); setPendingImport(null); setImportOpen(true); }} secondary disabled={backupBusy} /></View>
        {backupMessage ? <Text accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10, lineHeight: 19 }}>{backupMessage}</Text> : null}
      </View>
      <Button label={exporting ? 'Preparing export...' : 'Export my data'} onPress={exportData} disabled={exporting} />
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Widget preview</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
          {inDemoDb ? 'Preview rendered from the active demo database.' : 'Preview rendered from your local Today records.'}
        </Text>
        <HomeWidgetPreview {...widgetData} />
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Beta summary & feedback</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
          Share counts only — active days, top screens, and undo rate. Zero habit names, notes, or personal data leave your phone.
        </Text>
        <Button label="Share anonymous summary" secondary onPress={() => void exportAnonymousSummary()} />
        <View style={{ marginTop: 8 }}>
          <Button label="Report a bug / feedback" secondary onPress={() => void sendBugReport()} />
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: COLORS.border, marginTop: 14, paddingTop: 12 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 14 }}>Diagnostic flight recorder (local)</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4, marginBottom: 10, fontVariant: ['tabular-nums'] }}>
            {flightStats.totalEvents} events · {flightStats.rageTaps.length} rage taps · {flightStats.failedBackendOps} backend fails · {flightStats.invariantsFailed.length} invariant warns
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="Share diagnostic JSON" secondary onPress={() => void exportDiagnosticJson()} />
            </View>
            <Button label="Clear" secondary onPress={() => void clearDiagnosticLog()} />
          </View>
        </View>
        {lastCrash ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="Share last error" secondary onPress={() => void shareLastCrash()} />
            </View>
            <Button label="Clear" secondary onPress={() => void clearLastCrash()} />
          </View>
        ) : null}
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
          <View style={{ gap: 8 }}>
            <HoldToConfirm label="Hold to erase all data" destructive onConfirm={() => void eraseEverything()} />
            <Button label="Cancel" secondary disabled={backupBusy} onPress={() => setEraseArmed(false)} />
          </View>
        ) : <Button label="Erase all data" secondary onPress={() => setEraseArmed(true)} disabled={backupBusy} style={{ borderColor: COLORS.accentBorder }} textStyle={{ color: COLORS.danger }} />}
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Privacy & food data licenses</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 6, lineHeight: 20 }}>
          Your habits, workouts, and notes stay in SQLite on this device with no account or analytics server. Only optional online food search in Body → Fuel contacts Open Food Facts (ODbL open-data license) to fetch verified per-100\u00A0g nutrition values. Built-in Hinglish suggestions are name-only and never invent numbers.
        </Text>
      </View>
      {__DEV__ ? (
        <View style={{ marginTop: 12 }}>
          <Button label="Open diagnostics" onPress={() => router.push('/debug')} secondary />
        </View>
      ) : null}
      <View style={{ marginTop: 16, alignItems: 'center' }}>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
          Actions {appVersion} (build {buildNumber})
        </Text>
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
