import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Linking, Modal, Platform, ScrollView, Share, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { notifyActivityChanged } from '../../src/core/dataEvents';
import {
  appMetaRepository,
  habitsRepository,
  settingsRepository,
} from '../../src/db/launchRepositories';
import { cancelHabitReminders, getScheduledHabitReminders, prepareHabitReminders, resumeHabitReminder, syncHabitReminders } from '../../src/native/notifications';
import { DEFAULT_DAILY_REMINDER_LIMIT, MAX_DAILY_REMINDER_LIMIT, readReminderDeliveryState } from '../../src/db/reminderCalendar';
import { Screen } from '../../src/ui/Screen';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { TimeWheelField } from '../../src/ui/TimeWheelField';
import { Toggle } from '../../src/ui/Toggle';
import { LAST_CRASH_KEY } from '../../src/ui/ErrorBoundary';
import { getDatabase, getDatabaseContext, isUsingDemoDatabase, MAIN_DB_NAME, setActiveDatabase, subscribeToDatabaseChanges } from '../../src/db/sqlite';
import {
  captureDatabaseSnapshot,
  createDatabaseBackup,
  eraseSavedData,
  importBackupPayload,
  listDatabaseSnapshots,
  readDatabaseSnapshot,
  removeOlderRecoveryCopies,
} from '../../src/db/snapshots';
import { BackupSummary, DatabaseSnapshot, MAX_BACKUP_LENGTH, parseBackupPayload, serializeBackupPayload, summarizeBackupPayload } from '../../src/db/snapshotFormat';
import { replaceActiveWorkoutData } from '../../src/ui/activeWorkoutStore';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import {
  QA_PERSONA_KEY,
  QA_PERSONAS,
  resetDemoToOnboarding,
  seedQaPersona,
  type QaPersonaId,
} from '../../src/db/qaPersonas';
import { logFunnelEvent, summarizeFunnelLog } from '../../src/db/funnelLog';
import { summarizeFlightLog } from '../../src/core/flightRecorder';
import { shareDiagnosticBundle, wipeFlightLog } from '../../src/db/flightRecorderStorage';
import { HomeWidgetPreview } from '../../src/ui/ShareCardPreview';
import { readTodayWidgetSnapshot, supportsTodayWidget, type TodayWidgetSnapshot } from '../../src/native/todayWidget';

export default function SettingsScreen() {
  const [haptics, setHaptics] = useState(true);
  const [reminders, setReminders] = useState(false);
  const [remindersBusy, setRemindersBusy] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [dailyReminderLimit, setDailyReminderLimit] = useState(DEFAULT_DAILY_REMINDER_LIMIT);
  const [pausedReminders, setPausedReminders] = useState<{ id: string; name: string }[]>([]);
  const [exporting, setExporting] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [snapshotFiles, setSnapshotFiles] = useState<{ name: string; uri: string }[]>([]);
  const backupCount = snapshotFiles.filter(file => file.name.startsWith('snapshot-')).length;
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [privacyLinkError, setPrivacyLinkError] = useState(false);
  const privacyPolicyUrl = Constants.expoConfig?.extra?.privacyPolicyUrl as string | undefined;
  const [pendingImport, setPendingImport] = useState<{ snapshot: DatabaseSnapshot; summary: BackupSummary } | null>(null);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [quietError, setQuietError] = useState<string | null>(null);
  const [lastCrash, setLastCrash] = useState<Record<string, unknown> | null>(null);
  const [flightStats, setFlightStats] = useState(() => summarizeFlightLog());
  const [eraseArmed, setEraseArmed] = useState(false);
  const [recoveryCleanupOpen, setRecoveryCleanupOpen] = useState(false);
  const erasePending = useRef(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [activePersona, setActivePersona] = useState<QaPersonaId | null>(null);
  const inDemoDb = useSyncExternalStore(subscribeToDatabaseChanges, isUsingDemoDatabase);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const buildNumber = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
  const [widgetData, setWidgetData] = useState<TodayWidgetSnapshot>({
    expiresAt: 0, dateLabel: '', status: 'Loading today’s plan…', progress: '',
  });
  const insets = useSafeAreaInsets();

  const loadReminderLimits = useCallback(async () => {
    const [limit, state, habits] = await Promise.all([
      settingsRepository.getById('reminderDailyLimit'),
      readReminderDeliveryState(),
      habitsRepository.getAll(),
    ]);
    const value = limit?.value;
    setDailyReminderLimit(typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DAILY_REMINDER_LIMIT
      ? value : DEFAULT_DAILY_REMINDER_LIMIT);
    setPausedReminders(habits.filter(habit => habit.status === 'active' && habit.reminderEnabled !== false &&
      (state.unanswered[habit.id] ?? 0) >= 3));
  }, []);

  useFocusEffect(useCallback(() => {
    void loadReminderLimits().catch(() => setReminderError('Could not load reminder limits.'));
  }, [loadReminderLimits]));

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsRepository.getById('reminderDailyLimit'),
      readReminderDeliveryState(),
      habitsRepository.getAll(),
    ]).then(([limit, state, habits]) => {
      if (!active) return;
      const value = limit?.value;
      setDailyReminderLimit(typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DAILY_REMINDER_LIMIT
        ? value : DEFAULT_DAILY_REMINDER_LIMIT);
      setPausedReminders(habits.filter(habit => habit.status === 'active' && habit.reminderEnabled !== false &&
        (state.unanswered[habit.id] ?? 0) >= 3));
    }).catch(() => { if (active) setReminderError('Could not load reminder limits.'); });
    return () => { active = false; };
  }, [inDemoDb]);

  async function updateReminderLimit(value: number) {
    setRemindersBusy(true);
    setReminderError(null);
    try {
      await settingsRepository.create({ id: 'reminderDailyLimit', key: 'reminderDailyLimit', value });
      setDailyReminderLimit(value);
      await syncHabitReminders();
    } catch {
      setReminderError('Could not update the daily reminder limit.');
    } finally {
      setRemindersBusy(false);
    }
  }

  async function resumeReminder(id: string) {
    setRemindersBusy(true);
    setReminderError(null);
    try {
      await resumeHabitReminder(id);
      await loadReminderLimits();
    } catch {
      setReminderError('Could not resume this reminder. Try again.');
    } finally {
      setRemindersBusy(false);
    }
  }

  useFocusEffect(useCallback(() => {
    setFlightStats(summarizeFlightLog());
    setSeedMessage(null);
    if (__DEV__ && inDemoDb) {
      void appMetaRepository.getById(QA_PERSONA_KEY)
        .then(record => setActivePersona(typeof record?.value === 'string' ? record.value as QaPersonaId : null))
        .catch(() => setActivePersona(null));
    } else {
      setActivePersona(null);
    }
  }, [inDemoDb]));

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
        setSnapshotFiles(snapshots);
        setLastCrash(crash?.value && typeof crash.value === 'object' ? crash.value as Record<string, unknown> : null);
      })
      .catch(() => { if (active) setReminderError('Could not load reminder settings.'); });
    return () => { active = false; };
  }, [inDemoDb]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setWidgetData({ expiresAt: 0, dateLabel: '', status: 'Loading today’s plan…', progress: '' });
    void readTodayWidgetSnapshot(new Date())
      .then(snapshot => {
        if (active && inDemoDb === isUsingDemoDatabase()) setWidgetData(snapshot);
      })
      .catch(() => {
        if (active) setWidgetData({
          expiresAt: 0, dateLabel: '', status: 'Could not load today’s plan', progress: '',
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
        void logFunnelEvent('reminder_opted_in');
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
      setSnapshotFiles(snapshots);
      setBackupMessage('Backup saved on this device.');
    } catch {
      setBackupMessage('Could not create a backup. Check device storage and try again.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function cleanOlderRecoveryCopies() {
    if (backupBusy || isUsingDemoDatabase()) return;
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      await removeOlderRecoveryCopies();
      setRecoveryCleanupOpen(false);
      setBackupMessage('Older recovery copies removed. Your newest copy is available.');
    } catch {
      setBackupMessage('Could not remove every older recovery copy. Try again.');
    } finally {
      setSnapshotFiles(await listDatabaseSnapshots());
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
      setActivePersona(null);
      setSeedMessage('Returned to your real database.');
    } catch {
      setSeedMessage('Could not open your real database. Try again.');
    } finally {
      setSeeding(false);
    }
  }

  async function launchOnboardingInDemo() {
    if (!__DEV__ || seeding || backupBusy) return;
    setSeeding(true);
    setSeedMessage(null);
    try {
      await resetDemoToOnboarding();
      setActivePersona('fresh');
      router.replace('/onboarding');
    } catch {
      setSeedMessage('Could not reset demo database for onboarding.');
    } finally {
      setSeeding(false);
    }
  }

  async function loadQaPersona(personaId: QaPersonaId, label: string) {
    if (!__DEV__ || seeding || backupBusy) return;
    setSeeding(true);
    setSeedMessage(null);
    try {
      await seedQaPersona(personaId);
      setActivePersona(personaId);
      if (personaId === 'fresh') {
        router.replace('/onboarding');
        return;
      }
      setWidgetData(await readTodayWidgetSnapshot(new Date()).catch(() => ({
        expiresAt: 0, dateLabel: '', status: 'Could not load today’s plan', progress: '',
      })));
      setSeedMessage(`Loaded QA persona: ${label}.`);
    } catch {
      setSeedMessage('Could not load QA persona. Please try again.');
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

  async function previewImportFromFile() {
    if (backupBusy || isUsingDemoDatabase()) return;
    setBackupBusy(true);
    setImportError(null);
    let cachedUri: string | undefined;
    let webUri: string | undefined;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', 'application/octet-stream'],
        copyToCacheDirectory: true,
        base64: false,
      });
      if (result.canceled) return;
      const file = result.assets[0]!;
      if (Platform.OS === 'web') webUri = file.uri;
      else cachedUri = file.uri;
      if (isUsingDemoDatabase()) return;
      const info = cachedUri ? await FileSystem.getInfoAsync(cachedUri) : null;
      const size = info?.exists ? info.size : file.size;
      if (typeof size === 'number' && size > MAX_BACKUP_LENGTH) throw new Error('This backup is too large to import.');
      const raw = file.file ? await file.file.text() : await FileSystem.readAsStringAsync(file.uri);
      const snapshot = parseBackupPayload(raw);
      setPendingImport({ snapshot, summary: summarizeBackupPayload(snapshot) });
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Could not read that backup.');
    } finally {
      if (cachedUri) await FileSystem.deleteAsync(cachedUri, { idempotent: true }).catch(() => undefined);
      if (webUri?.startsWith('blob:')) URL.revokeObjectURL(webUri);
      setBackupBusy(false);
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
    const context = getDatabaseContext();
    setBackupBusy(true);
    setImportError(null);
    setBackupMessage(null);
    try {
      const database = await getDatabase(MAIN_DB_NAME);
      await replaceActiveWorkoutData(() => importBackupPayload(database, pendingImport.snapshot), 'restore', context);
      await syncHabitReminders().catch(() => undefined);
      notifyActivityChanged();
      const snapshots = await listDatabaseSnapshots();
      setSnapshotFiles(snapshots);
      setPendingImport(null);
      setImportOpen(false);
      setImportText('');
      setBackupMessage(`Imported ${pendingImport.summary.total} records. Your previous data is in a pre-restore snapshot.`);
    } catch (caught) {
      setImportError(caught instanceof Error && caught.message.startsWith('Could not save a recovery copy')
        ? caught.message : 'Import failed. Your current data is still in place.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function eraseEverything() {
    if (erasePending.current || backupBusy || exporting || isUsingDemoDatabase()) return;
    const context = getDatabaseContext();
    erasePending.current = true;
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const database = await getDatabase(MAIN_DB_NAME);
      await replaceActiveWorkoutData(async () => {
        await wipeFlightLog();
        await eraseSavedData(database);
      }, 'erase', context);
      await cancelHabitReminders();
      notifyActivityChanged();
      setSnapshotFiles([]);
      setReminders(false);
      setDailyReminderLimit(DEFAULT_DAILY_REMINDER_LIMIT);
      setPausedReminders([]);
      setRecoveryCleanupOpen(false);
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
      await FileSystem.writeAsStringAsync(uri, serializeBackupPayload(payload));
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Export Actions data' });
    } catch (error) {
      setBackupMessage(error instanceof Error && error.message.startsWith('This backup is too large')
        ? error.message : 'Could not export your data. Check device storage and try again.');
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
        typeof lastCrash.errorCode === 'string' && /^UI-[a-f0-9]{8}$/.test(lastCrash.errorCode)
          ? `Reference: ${lastCrash.errorCode}` : '',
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
        `(Habit names and notes are excluded.)`,
      ].join('\n');
      await Share.share({ message });
    } catch {
      setBackupMessage('Could not share summary right now.');
    }
  }

  return (
    <Screen>
      <Text variant="screenTitle" accessibilityRole="header" style={{ color: COLORS.text, marginBottom: 16 }}>Settings</Text>
      <Text variant="fieldLabel" style={{ color: COLORS.muted, marginBottom: 8 }}>Reminders</Text>
      <View style={{ minHeight: 72, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, marginBottom: 8 }}>
        <View style={{ flex: 1 }}>
          <Text variant="body" style={{ color: COLORS.text }}>Habit reminders</Text>
          <Text variant="caption" style={{ color: COLORS.muted, marginTop: 4 }}>Your device may ask for permission when you turn this on.</Text>
        </View>
        <Toggle accessibilityLabel="Habit reminders" disabled={remindersBusy} value={reminders} onValueChange={toggleReminders} />
      </View>
      {reminderError ? <Text accessibilityRole="alert" style={{ color: COLORS.danger, marginBottom: 8 }}>{reminderError}</Text> : null}
      {reminders ? <View style={{ gap: 8, marginBottom: 16 }}>
        <Text variant="fieldLabel">Daily reminder limit</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: MAX_DAILY_REMINDER_LIMIT }, (_, index) => index + 1).map(value => (
            <Button key={value} label={String(value)} accessibilityLabel={`${value} reminders per day`}
              accessibilityState={{ selected: value === dailyReminderLimit }}
              disabled={remindersBusy} secondary={value !== dailyReminderLimit} onPress={() => void updateReminderLimit(value)} />
          ))}
        </View>
        {pausedReminders.map(habit => (
          <View key={habit.id} style={{ gap: 6 }}>
            <Text variant="bodySmall">{habit.name} reminders are paused after three unanswered reminders.</Text>
            <Button label="Resume reminder" accessibilityLabel={`Resume reminders for ${habit.name}`} secondary
              disabled={remindersBusy} onPress={() => void resumeReminder(habit.id)} />
          </View>
        ))}
      </View> : null}
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 16 }}>
        <Text variant="body" style={{ color: COLORS.text }}>Quiet hours</Text>
        <Text variant="caption" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 10 }}>Reminders are silent during these hours.</Text>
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
                  minHeight: 48,
                  paddingHorizontal: 10,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: active ? COLORS.cream : COLORS.border,
                  backgroundColor: active ? COLORS.selectedSurface : COLORS.surface2,
                  justifyContent: 'center',
                }}
              >
                <Text variant="dataLabel" style={{ color: active ? COLORS.cream : COLORS.muted, fontVariant: ['tabular-nums'] }}>
                  {start}–{end}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ minHeight: 20, marginTop: 6, justifyContent: 'center' }}>
          {quietError ? <Text variant="caption" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: COLORS.danger }}>{quietError}</Text> : null}
        </View>
        <View style={{ marginTop: 6 }}><Button label="Save quiet hours" onPress={() => void saveQuietHours()} secondary /></View>
      </View>
      <Text variant="fieldLabel" style={{ color: COLORS.muted, marginBottom: 8 }}>App feedback</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, paddingHorizontal: 14, marginBottom: 16 }}>
        <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text variant="body" style={{ color: COLORS.text }}>Vibration</Text>
            <Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>Vibration for taps and confirmations.</Text>
          </View>
          <Toggle accessibilityLabel="Vibration" value={haptics} onValueChange={toggleHaptics} />
        </View>
      </View>
      <Text variant="fieldLabel" style={{ color: COLORS.muted, marginBottom: 8 }}>Data</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 10 }}>
        <Text variant="itemTitle" style={{ color: COLORS.text }}>On-device backup</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 12 }}>{inDemoDb ? 'Disabled in demo mode. Switch back to your real database to back up.' : backupCount === 0 ? 'No daily snapshots saved yet.' : `${backupCount} daily snapshot${backupCount === 1 ? '' : 's'} · up to 7 days kept on this\u00A0device`}</Text>
        <Button label={backupBusy ? 'Working…' : 'Back up now'} busy={backupBusy && !importOpen && !eraseArmed} onPress={() => void backupNow()} disabled={backupBusy || inDemoDb} />
        <View style={{ marginTop: 8 }}><Button label="Import backup" onPress={() => { setImportError(null); setPendingImport(null); setImportOpen(true); }} secondary disabled={backupBusy || inDemoDb || seeding} /></View>
        {!inDemoDb && snapshotFiles.filter(file => file.name.startsWith('pre-restore-')).length > 1 ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            {recoveryCleanupOpen ? <>
              <Text variant="bodySmall">Keep the newest copy made before a restore and delete the older recovery copies.</Text>
              <HoldToConfirm label="Delete older recovery copies" onConfirm={() => void cleanOlderRecoveryCopies()} disabled={backupBusy} />
              <Button label="Cancel" secondary disabled={backupBusy} onPress={() => setRecoveryCleanupOpen(false)} />
            </> : <Button label="Manage recovery copies" secondary disabled={backupBusy} onPress={() => setRecoveryCleanupOpen(true)} />}
          </View>
        ) : null}
        {backupMessage ? <Text variant="body" accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10 }}>{backupMessage}</Text> : null}
      </View>
      <Button label={exporting ? 'Preparing export…' : inDemoDb ? 'Export demo data' : 'Export my data'} busy={exporting} onPress={() => Alert.alert(
        'Export unencrypted backup?',
        'This JSON file can contain health records, habits, and notes. Anyone with a copy can read it. Keep it somewhere private.',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Export', onPress: () => void exportData() }],
      )} disabled={exporting || backupBusy || seeding} />
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text variant="itemTitle" style={{ color: COLORS.text }}>Home screen widget</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 12 }}>
          {supportsTodayWidget()
            ? 'Touch and hold your home screen, choose Widgets, then add Actions Today. Tap the widget to open Actions and refresh its snapshot.'
            : 'Actions Today is available in a native Android build.'}
          {inDemoDb ? ' This preview uses demo data.' : ''}
        </Text>
        <HomeWidgetPreview {...widgetData} />
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text variant="itemTitle" style={{ color: COLORS.text }}>Beta summary & feedback</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 12 }}>
          The summary includes activity counts, the screens you used most, and your undo rate. It excludes habit names and notes.
        </Text>
        <Button label="Share usage summary" secondary onPress={() => void exportAnonymousSummary()} />
        <View style={{ marginTop: 8 }}>
          <Button label="Send feedback" secondary onPress={() => void sendBugReport()} />
        </View>
        <Pressable accessibilityLabel="Diagnostics" accessibilityState={{ expanded: diagnosticsOpen }} onPress={() => setDiagnosticsOpen(open => !open)}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.xs }}>
          <Text variant="body" style={{ color: COLORS.text }}>Diagnostics</Text>
          <PrototypeIcon name={diagnosticsOpen ? 'up' : 'down'} size={18} color={COLORS.muted} />
        </Pressable>
        {diagnosticsOpen ? <View style={{ gap: SPACE.xs }}>
          <Text variant="itemTitle" style={{ color: COLORS.text }}>Diagnostic flight recorder (local)</Text>
          <Text variant="dataLabel" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 10, fontVariant: ['tabular-nums'] }}>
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
          <Text variant="itemTitle" style={{ color: COLORS.text }}>30-day sample data (dev only)</Text>
          <Text variant="body" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 12 }}>
            Runs in a separate demo database so your real data and 7-day backups are never touched.
          </Text>
          {!inDemoDb ? <Button label={seeding ? 'Opening demo…' : 'Open demo database'} busy={seeding} secondary onPress={() => void loadSampleData()} disabled={seeding || backupBusy} /> : null}
          {inDemoDb ? (
            <View style={{ marginTop: 8 }}>
              <Button label="Return to real data" onPress={() => void exitDemoDatabase()} disabled={seeding || backupBusy} />
            </View>
          ) : null}
          <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: COLORS.border }}>
            <Text variant="itemTitle" style={{ color: COLORS.text }}>Onboarding & QA personas</Text>
            <Text variant="caption" style={{ color: COLORS.muted, marginTop: 4, marginBottom: 10 }}>
              Loading a persona or replaying onboarding discards the current demo data, including any unfinished workout.
            </Text>
            <Button label={seeding ? 'Preparing…' : 'Replay onboarding (demo DB)'} secondary onPress={() => void launchOnboardingInDemo()} disabled={seeding || backupBusy} />
            <View style={{ gap: 8, marginTop: 12 }}>
              {QA_PERSONAS.filter(persona => persona.id !== 'fresh').map(persona => {
                const selected = inDemoDb && activePersona === persona.id;
                return (
                  <Pressable
                    key={persona.id}
                    accessibilityLabel={`Load QA persona ${persona.label}`}
                    accessibilityState={{ selected }}
                    disabled={seeding || backupBusy}
                    haptic="selection"
                    onPress={() => void loadQaPersona(persona.id, persona.label)}
                    style={{
                      minHeight: 54,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: selected ? COLORS.accentBorder : COLORS.border,
                      backgroundColor: selected ? COLORS.selectedSurface : COLORS.surface2,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      opacity: seeding || backupBusy ? 0.6 : 1,
                    }}
                  >
                    <Text variant="itemTitle" style={{ color: selected ? COLORS.accent : COLORS.text }}>
                      {persona.label}{selected ? ' · Active' : ''}
                    </Text>
                    <Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>
                      {persona.summary}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {seedMessage ? <Text variant="body" accessibilityRole="alert" style={{ color: COLORS.muted, marginTop: 10 }}>{seedMessage}</Text> : null}
        </View>
      ) : null}
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text variant="itemTitle" style={{ color: COLORS.text }}>Erase everything</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginVertical: 8 }}>This permanently removes records and snapshots stored by Actions. Copies you already saved or shared are kept by their destination.</Text>
        {eraseArmed && !inDemoDb ? (
          <View style={{ gap: 8 }}>
            <HoldToConfirm label="Hold to erase all data" destructive onConfirm={() => void eraseEverything()} />
            <Button label="Cancel" secondary disabled={backupBusy} onPress={() => setEraseArmed(false)} />
          </View>
        ) : <Button label="Erase all data" secondary onPress={() => setEraseArmed(true)} disabled={backupBusy || exporting || inDemoDb} style={{ borderColor: COLORS.accentBorder }} textStyle={{ color: COLORS.danger }} />}
      </View>
      <View style={{ marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14 }}>
        <Text variant="itemTitle" style={{ color: COLORS.text }}>Privacy & food data licenses</Text>
        <Text variant="body" style={{ color: COLORS.muted, marginTop: 6 }}>
          Actions stores habits, workouts, food, sleep, notes, and usage diagnostics on this device. When you choose online food search, Actions sends your search text to Open Food Facts for nutrition values. Backups and shared recaps can contain private information.
        </Text>
        {privacyPolicyUrl ? <Button label="Privacy policy" secondary onPress={() => {
          setPrivacyLinkError(false);
          void Linking.openURL(privacyPolicyUrl).catch(() => setPrivacyLinkError(true));
        }} /> : null}
        {privacyLinkError ? <Text accessibilityRole="alert">Could not open the privacy policy.</Text> : null}
      </View>
      <View style={{ marginTop: 16, alignItems: 'center' }}>
        <Text variant="caption" style={{ color: COLORS.muted }}>
          Actions {appVersion} (build {buildNumber})
        </Text>
      </View>
      <Modal visible={importOpen && !inDemoDb} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!backupBusy) { setImportOpen(false); setPendingImport(null); } }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.overlay }}>
          <View accessibilityViewIsModal style={{ backgroundColor: COLORS.surface, borderTopLeftRadius: RADII.sheet, borderTopRightRadius: RADII.sheet, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: Math.max(insets.bottom, SPACE.lg), maxHeight: '85%' }}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text variant="title" accessibilityRole="header" style={{ color: COLORS.text }}>
                {pendingImport ? 'Confirm import' : 'Import backup'}
              </Text>
              {pendingImport ? (
                <>
                  <Text variant="body" style={{ color: COLORS.muted, marginTop: 8, marginBottom: 14 }}>
                    Backup from {pendingImport.summary.createdAt.slice(0, 10)}. Actions saves a recovery copy on this device before replacing your current data.
                  </Text>
                  <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 14, gap: 6, marginBottom: 16 }}>
                    <Text variant="caption" style={{ color: COLORS.text }}>Habits: {pendingImport.summary.habits}</Text>
                    <Text variant="caption" style={{ color: COLORS.text }}>Check-ins: {pendingImport.summary.checkIns}</Text>
                    <Text variant="caption" style={{ color: COLORS.text }}>Workouts: {pendingImport.summary.workouts}</Text>
                    <Text variant="caption" style={{ color: COLORS.text }}>Goals: {pendingImport.summary.goals}</Text>
                    <Text variant="caption" style={{ color: COLORS.text }}>Logs: {pendingImport.summary.logs}</Text>
                    <Text variant="caption" style={{ color: COLORS.text }}>Learning topics: {pendingImport.summary.learnings}</Text>
                    <Text variant="caption" style={{ color: COLORS.text, marginTop: 4 }}>Total records: {pendingImport.summary.total}</Text>
                  </View>
                  {importError ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 10 }}>{importError}</Text> : null}
                  <View style={{ gap: SPACE.sm }}>
                    <Button label={backupBusy ? 'Importing…' : 'Import & replace'} busy={backupBusy} disabled={backupBusy} onPress={() => void confirmImport()} />
                    <Button label="Back" secondary disabled={backupBusy} onPress={() => setPendingImport(null)} />
                  </View>
                </>
              ) : (
                <>
                  <Text variant="body" style={{ color: COLORS.muted, marginTop: 8, marginBottom: 12 }}>
                    Choose a backup file or a saved snapshot. You can also paste the contents of a backup file.
                  </Text>
                  <Button label="Choose backup file" secondary busy={backupBusy} disabled={backupBusy} onPress={() => void previewImportFromFile()} style={{ marginBottom: 12 }} />
                  <TextInput
                    multiline
                    value={importText}
                    onChangeText={setImportText}
                    accessibilityLabel="Backup JSON text"
                    placeholder='{"schemaVersion":1,"exportedAt":"...","habits":[...]}'
                    placeholderTextColor={COLORS.muted}
                    textAlignVertical="top"
                    style={{ minHeight: 120, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, padding: 12, marginBottom: 12 }}
                  />
                  {importError ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 10 }}>{importError}</Text> : null}
                  <Button label="Preview pasted JSON" disabled={backupBusy || !importText.trim()} onPress={previewImportFromText} />
                  {snapshotFiles.length > 0 ? (
                    <View style={{ marginTop: 18 }}>
                      <Text variant="fieldLabel" style={{ color: COLORS.muted, marginBottom: 8 }}>Saved snapshots</Text>
                      <View style={{ gap: 6 }}>
                        {snapshotFiles.map(file => {
                          const label = file.name.startsWith('pre-restore-')
                            ? `Before restore · ${file.name.slice(12, 22)} ${file.name.slice(23, 28).replace('-', ':')} UTC`
                            : file.name.replace(/^snapshot-/, '').replace(/\.json$/, '');
                          return (
                            <Pressable
                              key={file.name}
                              accessibilityLabel={`Preview snapshot ${label}`}
                              onPress={() => void previewImportFromSnapshot(file.uri)}
                              disabled={backupBusy}
                              style={{ minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2, paddingHorizontal: 14, justifyContent: 'center' }}
                            >
                              <Text variant="caption" style={{ color: COLORS.text }}>{label}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                  <View style={{ marginTop: 14 }}>
                    <Button label="Cancel" secondary disabled={backupBusy} onPress={() => { setImportOpen(false); setImportError(null); }} />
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
