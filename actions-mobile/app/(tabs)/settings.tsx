import { useEffect, useState } from 'react';
import { Text, TextInput, View, Switch } from 'react-native';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { COLORS } from '../../src/theme/colors';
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
  auditsRepository,
} from '../../src/db/launchRepositories';
import { cancelHabitReminders, getScheduledHabitReminders, prepareHabitReminders, scheduleHabitReminder } from '../../src/native/notifications';
import { Screen } from '../../src/ui/Screen';
import { Button } from '../../src/ui/Button';
import { useMotionPreference } from '../../src/theme/MotionPreference';
import { clearAIProviderConfig, getAIProviderConfig, saveAIProviderConfig } from '../../src/core/aiProvider';

export default function SettingsScreen() {
  const [haptics, setHaptics] = useState(true);
  const [reminders, setReminders] = useState(false);
  const [remindersBusy, setRemindersBusy] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { liteMotion, setLiteMotion } = useMotionPreference();
  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  useEffect(() => {
    settingsRepository.getById('hapticsEnabled').then(record => setHaptics(record?.value !== false));
    Promise.all([settingsRepository.getById('remindersEnabled'), getScheduledHabitReminders()])
      .then(([record, scheduled]) => setReminders(record ? record.value === true : scheduled.length > 0))
      .catch(() => setReminderError('Could not load reminder settings.'));
    getAIProviderConfig().then(config => {
      setAiBaseUrl(config.baseUrl);
      setAiModel(config.model);
      setAiConfigured(config.configured);
    }).catch(() => setAiMessage('Could not load AI provider settings.'));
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
        await cancelHabitReminders();
        const habits = await habitsRepository.getAll();
        for (const habit of habits.filter(item => item.status === 'active').slice(0, 3)) {
          await scheduleHabitReminder(habit.name, 8, 0, habit.id, habit.frequency ?? { type: 'daily' });
        }
      } else {
        await cancelHabitReminders();
      }
      await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value });
      setReminders(value);
    } catch {
      if (value) await cancelHabitReminders().catch(() => undefined);
      setReminderError('Could not update reminders. Please try again.');
    } finally {
      setRemindersBusy(false);
    }
  }

  async function saveAIConfig() {
    setAiBusy(true);
    setAiMessage(null);
    try {
      const config = await saveAIProviderConfig({ apiKey: aiApiKey, baseUrl: aiBaseUrl, model: aiModel });
      setAiApiKey('');
      setAiConfigured(config.configured);
      setAiMessage(config.configured
        ? 'Provider settings saved. The key is stored securely on this device.'
        : 'Provider settings saved. Add an API key to enable AI features.');
    } catch (cause) {
      setAiMessage(cause instanceof Error ? cause.message : 'Could not save AI provider settings.');
    } finally {
      setAiBusy(false);
    }
  }

  async function removeAIKey() {
    setAiBusy(true);
    setAiMessage(null);
    try {
      await clearAIProviderConfig();
      setAiConfigured(false);
      setAiMessage('AI provider key removed from this device.');
    } catch {
      setAiMessage('Could not remove the AI provider key.');
    } finally {
      setAiBusy(false);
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
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Export Actions Tracker data' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase' }}>More · Settings</Text>
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 42, fontFamily: 'InstrumentSerif_400Regular', marginTop: 10, marginBottom: 16 }}>Make it <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>yours.</Text></Text>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 8 }}>Reminders</Text>
      <View style={{ minHeight: 72, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, marginBottom: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Habit reminders</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, marginTop: 4 }}>Permission is requested when enabled</Text>
        </View>
        <Switch accessibilityLabel="Habit reminders" disabled={remindersBusy} value={reminders} onValueChange={toggleReminders} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
      </View>
      {reminderError ? <Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>{reminderError}</Text> : null}
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginTop: 12, marginBottom: 8 }}>Ved · AI provider</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 8 }}>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, lineHeight: 18, marginBottom: 10 }}>
          AI requests send the selected activity evidence to your provider. Your API key stays in secure device storage.
        </Text>
        <TextInput value={aiBaseUrl} onChangeText={setAiBaseUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="AI provider HTTPS URL" placeholder="https://api.groq.com/openai/v1" placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, marginBottom: 8 }} />
        <TextInput value={aiModel} onChangeText={setAiModel} autoCapitalize="none" autoCorrect={false} accessibilityLabel="AI model" placeholder="Model name" placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, marginBottom: 8 }} />
        <TextInput value={aiApiKey} onChangeText={setAiApiKey} autoCapitalize="none" autoCorrect={false} secureTextEntry accessibilityLabel="AI provider API key" placeholder={aiConfigured ? 'Key saved securely · enter to replace' : 'Provider API key'} placeholderTextColor={COLORS.muted} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, marginBottom: 10 }} />
        <Button label={aiBusy ? 'Saving…' : 'Save AI provider'} onPress={() => void saveAIConfig()} disabled={aiBusy || !aiBaseUrl.trim() || !aiModel.trim()} />
        {aiConfigured ? <View style={{ marginTop: 8 }}><Button label="Remove saved API key" secondary onPress={() => void removeAIKey()} disabled={aiBusy} /></View> : null}
        {aiMessage ? <Text accessibilityRole="alert" style={{ color: aiMessage.startsWith('Provider settings saved') || aiMessage.startsWith('AI provider key removed') ? COLORS.muted : COLORS.accent, fontFamily: 'Geist_400Regular', marginTop: 10 }}>{aiMessage}</Text> : null}
      </View>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, marginBottom: 16 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Quiet hours</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, marginTop: 4 }}>22:00 - 07:00</Text>
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 8 }}>Motion and feel</Text>
      <View style={{ minHeight: 64, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 8 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Haptics</Text>
        <Switch accessibilityLabel="Haptics" value={haptics} onValueChange={toggleHaptics} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
      </View>
      <View style={{ minHeight: 72, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, marginBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>Lite motion</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, marginTop: 4 }}>Calmer animation</Text>
        </View>
        <Switch accessibilityLabel="Lite motion" value={liteMotion} onValueChange={setLiteMotion} trackColor={{ false: COLORS.border, true: COLORS.accent }} thumbColor={COLORS.text} />
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 8 }}>Data</Text>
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
