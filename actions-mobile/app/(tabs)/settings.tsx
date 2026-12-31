import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  settingsRepository,
} from '../../src/db/launchRepositories';
import { syncAndSettleHabitOccurrences } from '../../src/db/settleOccurrences';
import { cancelHabitReminders, getScheduledHabitReminders, prepareHabitReminders, syncHabitReminders } from '../../src/native/notifications';
import { Screen } from '../../src/ui/Screen';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { TimeWheelField } from '../../src/ui/TimeWheelField';
import { Toggle } from '../../src/ui/Toggle';
import { LAST_CRASH_KEY } from '../../src/ui/ErrorBoundary';
import { getDatabase, isUsingDemoDatabase, MAIN_DB_NAME, setActiveDatabase, subscribeToDatabaseChanges } from '../../src/db/sqlite';
import {
  captureDatabaseSnapshot,
  createDatabaseBackup,
  eraseSavedData,
  importBackupPayload,
  listDatabaseSnapshots,
  readDatabaseSnapshot,
} from '../../src/db/snapshots';
import { BackupSummary, DatabaseSnapshot, parseBackupPayload, summarizeBackupPayload } from '../../src/db/snapshotFormat';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { computeTodayMetrics } from '../../src/core/activityMetrics';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import { summarizeFunnelLog } from '../../src/db/funnelLog';
import { summarizeFlightLog } from '../../src/core/flightRecorder';
import { shareDiagnosticBundle, wipeFlightLog } from '../../src/db/flightRecorderStorage';
import { HomeWidgetPreview } from '../../src/ui/ShareCardPreview';
import { supportsTodayWidget } from '../../src/native/todayWidget';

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
  const erasePending = useRef(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const inDemoDb = useSyncExternalStore(subscribeToDatabaseChanges, isUsingDemoDatabase);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const buildNumber = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
  const [widgetData, setWidgetData] = useState({
    habitName: 'Loading today’s plan…',
    completedToday: 0,
    scheduledToday: 0,
    weekCompleted: [false, false, false, false, false, false, false],
  });
  const insets = useSafeAreaInsets();

  useFocusEffect(useCallback(() => {
    setFlightStats(summarizeFlightLog());
    setSeedMessage(null);
  }, []));

  useEffect(() => subscribeToDatabaseChanges(() => {
    setEraseArmed(false);
    setImportOpen(false);
    setPendingImport(null);
    setImportText('');
    setBackupMessage(null);
  }), []);

  useEffect(() => {
    let active = true;
    Promise.all([settingsRepository.getById('remindersEnabled'), getScheduledHabitReminders(), settingsRepository.getById('quietHours'), inDemoDb ? [] : listDatabaseSnapshots(), settingsRepository.getById(LAST_CRASH_KEY), settingsRepository.getById('hapticsEnabled')])
      .then(([record, scheduled, quiet, snapshots, crash, hapticsRecord]) => {
        if (!active) return;
        setHaptics(hapticsRecord?.value !== false);
        setReminders(record ? record.value === true : scheduled.length > 0);
        const hours = quiet?.value && typeof quiet.value === 'object' ? quiet.value as { start?: string; end?: string } : {};
        setQuietStart(hours.start ?? '22:00');
        setQuietEnd(hours.end ?? '07:00');
        setBackupCount(snapshots.length);
        setSnapshotFiles(snapshots);
        setLastCrash(crash?.value && typeof crash.value === 'object' ? crash.value as Record<string, unknown> : null);
      })
      .catch(() => { if (active) setReminderError('Could not load reminder settings.'); });
    return () => { active = false; };
  }, [inDemoDb]);

  useFocusEffect(useCallback(() => {
    let active = true;
    const today = localDateStr();
    void syncAndSettleHabitOccurrences(today)
      .then(({ habits, occurrences, restDates }) => {
        if (!active || inDemoDb !== isUsingDemoDatabase()) return;
        const restDay = restDates.has(today);
        const metrics = computeTodayMetrics(habits, occurrences, today, restDay);
        const weekCompleted = Array.from({ length: 7 }, (_, i) => {
          const day = subtractDays(today, 6 - i);
          return occurrences.some(o => o.scheduledFor === day && o.status === 'completed');
        });
        setWidgetData({
          habitName: restDay ? 'Rest day' : metrics.nextHabit?.name
            ?? (metrics.allDone ? 'All done' : habits.some(habit => habit.status === 'active') ? 'No open check-ins today' : 'Add a habit'),
          completedToday: metrics.completedCount,
          scheduledToday: metrics.scheduledCount,
          weekCompleted,
        });
      })
      .catch(() => {
        if (active) setWidgetData({
          habitName: 'Could not load today’s plan',
          completedToday: 0,
          scheduledToday: 0,
          weekCompleted: [false, false, false, false, false, false, false],
        });
      });
    return () => { active = false; };
  }, [inDemoDb]));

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
        await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value: false });
        setReminders(false);
        await cancelHabitReminders();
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
      setQuietError('Choose a valid start and end time.');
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
    if (backupBusy || isUsingDemoDatabase()) return;
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      await createDatabaseBackup(await getDatabase(MAIN_DB_NAME));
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

  async function loadSampleData() {
    if (!__DEV__ || seeding || backupBusy) return;
    setSeeding(true);
    setSeedMessage(null);
    try {
      await seedThirtyDaySampleData();
      setSeedMessage('Opened your demo database.');
    } catch {
      setSeedMessage('Could not load sample data. Please try again.');
    } finally {
      setSeeding(false);
    }
  }

  async function exitDemoDatabase() {
    if (!__DEV__ || seeding || backupBusy) return;
    setSeeding(true);
    try {
      await setActiveDatabase(MAIN_DB_NAME);
      setSeedMessage('Returned to your real database.');
    } catch {
      setSeedMessage('Could not open your real database. Try again.');
    } finally {
      setSeeding(false);
    }
  }

  function previewImportFromText() {
    if (isUsingDemoDatabase()) return;
    setImportError(null);
    try {
      const snapshot = parseBackupPayload(importText);
      setPendingImport({ snapshot, summary: summarizeBackupPayload(snapshot) });
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Could not read that backup.');
    }
  }

  async function previewImportFromSnapshot(uri: string) {
    if (isUsingDemoDatabase()) return;
    setImportError(null);
    const snapshot = await readDatabaseSnapshot(uri);
    if (isUsingDemoDatabase()) return;
    if (!snapshot) {
      setImportError('That saved snapshot could not be read.');
      return;
    }
    setPendingImport({ snapshot, summary: summarizeBackupPayload(snapshot) });
  }

  async function confirmImport() {
    if (!pendingImport || backupBusy || isUsingDemoDatabase()) return;
    setBackupBusy(true);
    setImportError(null);
    setBackupMessage(null);
    try {
      await importBackupPayload(await getDatabase(MAIN_DB_NAME), pendingImport.snapshot);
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
    if (erasePending.current || backupBusy || exporting || isUsingDemoDatabase()) return;
    erasePending.current = true;
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      await wipeFlightLog();
      await eraseSavedData(await getDatabase(MAIN_DB_NAME));
      await cancelHabitReminders();
      notifyActivityChanged();
      setBackupCount(0);
      setSnapshotFiles([]);
      setReminders(false);
      setLastCrash(null);
      setEraseArmed(false);
      setBackupMessage('All app data and local backups were erased.');
    } catch {
      setBackupMessage('Could not erase all data. Please try again.');
    } finally {
      erasePending.current = false;
      setBackupBusy(false);
    }
  }

  async function exportData() {
    const isDemoExport = isUsingDemoDatabase();
    setExporting(true);
    try {
      const payload = await captureDatabaseSnapshot(await getDatabase());
      const uri = `${FileSystem.documentDirectory}${isDemoExport ? 'actions-demo-export.json' : 'actions-tracker-export.json'}`;
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2));
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Export Actions data' });
    } catch {
      setBackupMessage('Could not export your data. Check device storage and try again.');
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
        'Error: Unexpected display error',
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
    try {
      await wipeFlightLog();
      setFlightStats(summarizeFlightLog());
      setBackupMessage('Diagnostic log cleared.');
    } catch {
      setBackupMessage('Could not clear the saved diagnostic log.');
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
        <Toggle accessibilityLabel="Habit reminders" disabled={remindersBusy} value={reminders} onValueChange={toggleReminders} />
      </View>
      {reminderError ? <Text accessibilityRole="alert" style={{ color: COLORS.danger, marginBottom: 8 }}>{reminderError}</Text> : null}
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 16 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Quiet hours</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, lineHeight: 18, marginTop: 4, marginBottom: 10 }}>Reminders inside this window stay silent.</Text>
        <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
          <TimeWheelField label="Start" title="Quiet hours start" value={quietStart} style={{ flex: 1, minWidth: 0 }} onChange={value => { setQuietStart(value); setQuietError(null); }} />
          <TimeWheelField label="End" title="Quiet hours end" value={quietEnd} style={{ flex: 1, minWidth: 0 }} onChange={value => { setQuietEnd(value); setQuietError(null); }} />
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
        <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Haptics</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 2 }}>Subtle ticks on taps and wins</Text>
          </View>
          <Toggle accessibilityLabel="Haptics" value={haptics} onValueChange={toggleHaptics} />
        </View>
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 }}>Data</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 10 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>On-device backup</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12 }}>{inDemoDb ? 'Disabled in demo mode. Switch back to your real database to back up.' : backupCount === 0 ? 'No daily snapshots saved yet.' : `${backupCount} daily snapshot${backupCount === 1 ? '' : 's'} · up to 7 days kept on this\u00A0device`}</Text>
        <Button label={backupBusy ? 'Working…' : 'Back up now'} busy={backupBusy && !importOpen && !eraseArmed} onPress={() => void backupNow()} disabled={backupBusy || inDemoDb} />
        <View style={{ marginTop: 8 }}><Button label="Import backup JSON" onPress={() => { setImportError(null); setPendingImport(null); setImportOpen(true); }} secondary disabled={backupBusy || inDemoDb || seeding} /></View>
        {backupMessage ? <Text accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10, lineHeight: 19 }}>{backupMessage}</Text> : null}
      </View>
      <Button label={exporting ? 'Preparing export…' : inDemoDb ? 'Export demo data' : 'Export my data'} busy={exporting} onPress={exportData} disabled={exporting || backupBusy || seeding} />
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Home screen widget preview</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
          {supportsTodayWidget() ? 'Long-press your home screen, choose Widgets, then add Actions Today.' : 'The Android home screen widget is available in a native Actions build.'}
          {inDemoDb ? ' This preview uses demo data.' : ''}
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
        <Pressable accessibilityLabel="Diagnostics" accessibilityState={{ expanded: diagnosticsOpen }} onPress={() => setDiagnosticsOpen(open => !open)}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.xs }}>
          <Text style={{ ...TYPOGRAPHY.body, color: COLORS.text }}>Diagnostics</Text>
          <PrototypeIcon name={diagnosticsOpen ? 'up' : 'down'} size={18} color={COLORS.muted} />
        </Pressable>
        {diagnosticsOpen ? <View style={{ gap: SPACE.xs }}>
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
        {lastCrash ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="Share last error" secondary onPress={() => void shareLastCrash()} />
            </View>
            <Button label="Clear" secondary onPress={() => void clearLastCrash()} />
          </View>
        ) : null}
        {__DEV__ ? <Button label="Open repository diagnostics" onPress={() => router.push('/debug')} secondary /> : null}
        </View> : null}
      </View>
      {__DEV__ ? (
        <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>30-day sample data (dev only)</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, marginBottom: 12, lineHeight: 20 }}>
            Runs in a separate demo database so your real data and 7-day backups are never touched.
          </Text>
          {!inDemoDb ? <Button label={seeding ? 'Opening demo…' : 'Open demo database'} busy={seeding} secondary onPress={() => void loadSampleData()} disabled={seeding || backupBusy} /> : null}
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
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginVertical: 8, lineHeight: 20 }}>This permanently removes records and snapshots stored by Actions. Copies you already saved or shared are kept by their destination.</Text>
        {eraseArmed && !inDemoDb ? (
          <View style={{ gap: 8 }}>
            <HoldToConfirm label="Hold to erase all data" destructive onConfirm={() => void eraseEverything()} />
            <Button label="Cancel" secondary disabled={backupBusy} onPress={() => setEraseArmed(false)} />
          </View>
        ) : <Button label="Erase all data" secondary onPress={() => setEraseArmed(true)} disabled={backupBusy || exporting || inDemoDb} style={{ borderColor: COLORS.accentBorder }} textStyle={{ color: COLORS.danger }} />}
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Privacy & food data licenses</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 6, lineHeight: 20 }}>
          Your habits, workouts, and notes stay on this device. Optional online food search in Vitality → Fuel uses Open Food Facts (ODbL open-data license) for per-100\u00A0g nutrition values. Built-in Hinglish suggestions provide food names.
        </Text>
      </View>
      <View style={{ marginTop: 16, alignItems: 'center' }}>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
          Actions {appVersion} (build {buildNumber})
        </Text>
      </View>
      <Modal visible={importOpen && !inDemoDb} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!backupBusy) { setImportOpen(false); setPendingImport(null); } }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.overlay }}>
          <View accessibilityViewIsModal style={{ backgroundColor: COLORS.surface, borderTopLeftRadius: RADII.sheet, borderTopRightRadius: RADII.sheet, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: Math.max(insets.bottom, SPACE.lg), maxHeight: '85%' }}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text accessibilityRole="header" style={{ ...TYPOGRAPHY.title, color: COLORS.text }}>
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
                  <View style={{ gap: SPACE.sm }}>
                    <Button label={backupBusy ? 'Importing…' : 'Import & replace'} busy={backupBusy} disabled={backupBusy} onPress={() => void confirmImport()} />
                    <Button label="Back" secondary disabled={backupBusy} onPress={() => setPendingImport(null)} />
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
