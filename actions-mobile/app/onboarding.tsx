import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { COPY } from '../src/copy';
import { appMetaRepository } from '../src/db/launchRepositories';
import { logFunnelEvent } from '../src/db/funnelLog';
import {
  commitOnboarding, loadOnboardingDraft, saveOnboardingDraft,
} from '../src/db/onboardingCommit';
import type { OnboardingDraft } from '../src/db/onboardingCommit';
import { TimeWheelField } from '../src/ui/TimeWheelField';
import { QA_PERSONAS, resetDemoToOnboarding, seedQaPersona, type QaPersonaMeta } from '../src/db/qaPersonas';
import { isUsingDemoDatabase, MAIN_DB_NAME, setActiveDatabase, subscribeToDatabaseChanges } from '../src/db/sqlite';
import { prepareHabitReminders, syncHabitReminders } from '../src/native/notifications';
import { COLORS } from '../src/theme/colors';
import { RADII } from '../src/theme/radii';
import { SPACE } from '../src/theme/spacing';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { PlanningField, planningStyles as styles } from '../src/ui/PlanningForm';
import { Pressable } from '../src/ui/Pressable';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

const emptyDraft: OnboardingDraft = { goal: '', why: '', action: '', repeat: false, routine: '', reminder: false, mode: 'goal' };

export default function OnboardingScreen() {
  const [draft, setDraft] = useState<OnboardingDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qaOpen, setQaOpen] = useState(true);
  const [selectedQaId, setSelectedQaId] = useState<QaPersonaMeta['id'] | null>(null);
  const inDemoDb = useSyncExternalStore(subscribeToDatabaseChanges, isUsingDemoDatabase);
  const pending = useRef(false);
  const autosave = useRef(Promise.resolve());

  const load = useCallback(async () => {
    try {
      const saved = await loadOnboardingDraft();
      setDraft(saved);
      setError('');
    } catch {
      setError('Could not open your plan.');
    }
  }, []);
  useEffect(() => {
    let active = true;
    void loadOnboardingDraft().then(value => {
      if (active) {
        setDraft(value);
        void logFunnelEvent('onboarding_started');
      }
    }).catch(() => {
      if (active) setError('Could not open your plan.');
    });
    return () => { active = false; };
  }, []);

  function update(patch: Partial<OnboardingDraft>) {
    if (!draft || pending.current) return;
    const updated = { ...draft, ...patch };
    setDraft(updated);
    autosave.current = autosave.current
      .then(() => saveOnboardingDraft(updated))
      .catch(() => { setError('Could not save your draft. Your entries are still here.'); });
  }

  async function finish(value: OnboardingDraft) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await autosave.current;
      let accepted = value;
      if (value.action.trim() && value.repeat && value.reminder) {
        const granted = await prepareHabitReminders().catch(() => false);
        accepted = { ...value, reminder: granted };
      }
      await commitOnboarding(accepted);
      await logFunnelEvent('onboarding_finished');
      if (accepted.action.trim() && accepted.repeat && accepted.reminder) {
        void syncHabitReminders().catch(() => undefined);
        void logFunnelEvent('reminder_opted_in');
      }
      router.replace('/(tabs)/today');
    } catch {
      setError('Could not save your plan. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function prefillPersona(persona: QaPersonaMeta) {
    if (!__DEV__ || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await autosave.current;
      await resetDemoToOnboarding();
      const next: OnboardingDraft = { ...persona.onboardingDraft };
      await saveOnboardingDraft(next);
      setDraft(next);
      setSelectedQaId(persona.id);
    } catch {
      setError('Could not load that QA persona draft.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function jumpToSeededPersona(persona: QaPersonaMeta) {
    if (!__DEV__ || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await autosave.current;
      await seedQaPersona(persona.id);
      if (persona.id === 'fresh') {
        setDraft({ ...emptyDraft });
        setSelectedQaId('fresh');
        return;
      }
      router.replace('/(tabs)/today');
    } catch {
      setError('Could not seed that QA persona.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function openRealData() {
    if (!__DEV__ || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await autosave.current;
      await setActiveDatabase(MAIN_DB_NAME);
      const onboarded = await appMetaRepository.getById('onboarded');
      if (onboarded?.value === true) {
        router.replace('/(tabs)/today');
      } else {
        setDraft(await loadOnboardingDraft());
        setSelectedQaId(null);
      }
    } catch {
      setError('Could not open your real database.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const routineMode = draft?.mode === 'routine';
  return (
    <Screen>
      <View style={styles.stack}>
        {__DEV__ ? (
          <View style={{ borderRadius: RADII.pill, borderWidth: 1, borderColor: inDemoDb ? COLORS.accentBorder : COLORS.border, backgroundColor: inDemoDb ? COLORS.accentSoft : COLORS.surface, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start' }}>
            <Text variant="caption" style={{ color: inDemoDb ? COLORS.accent : COLORS.muted }}>
              {inDemoDb ? 'DEV QA · Demo DB (real data safe)' : 'DEV QA · Real DB'}
            </Text>
          </View>
        ) : null}
        <Text accessibilityRole="header" variant="display">{COPY.onboarding.headline}</Text>
        <Text variant="bodyLarge">{COPY.onboarding.subline}</Text>
        {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
        {draft ? (
          <>
            {([
              { mode: 'goal', label: 'Set a goal' },
              { mode: 'routine', label: 'Build a routine' },
              { mode: 'action', label: 'Add an action' },
            ] as const).map(({ mode, label }) => (
              <Button key={mode} label={label} secondary disabled={busy} accessibilityState={{ selected: draft.mode === mode }}
                onPress={() => update({ mode })} />
            ))}
            {routineMode ? (
              <PlanningField label="Routine name (optional)" value={draft.routine ?? ''} onChangeText={routine => update({ routine })} maxLength={120} editable={!busy} />
            ) : draft.mode !== 'action' ? (
              <>
                <PlanningField label="What are you working toward?" value={draft.goal} onChangeText={goal => update({ goal })} maxLength={120} editable={!busy} />
              </>
            ) : null}
            <PlanningField label="Your first action (optional)" value={draft.action} onChangeText={action => update({ action })} maxLength={120} editable={!busy} />
            {draft.action.trim() ? <Button label={draft.repeat ? 'Schedule · Daily' : 'Schedule · Today only'} secondary disabled={busy} onPress={() => update({ repeat: !draft.repeat })} /> : null}
            {draft.repeat && draft.action.trim() ? (
              <>
                <Button label={draft.reminder ? 'Remove reminder' : 'Add a reminder'} secondary disabled={busy} onPress={() => update({ reminder: !draft.reminder })} />
                {draft.reminder ? <TimeWheelField label="Reminder time" value={draft.reminderTime ?? '08:00'} disabled={busy} onChange={reminderTime => update({ reminderTime })} /> : null}
              </>
            ) : null}
            <Text variant="fieldLabel" accessibilityRole="header">Your workspace</Text>
            <Text variant="bodySmall">Today, Goals, Progress, and More{draft.pinVitality ? ' · Vitality pinned' : ''}.</Text>
            <Button label={draft.pinVitality ? 'Unpin Vitality' : 'Pin Vitality'} secondary disabled={busy} onPress={() => update({ pinVitality: !draft.pinVitality })} />
            <Text variant="bodySmall">Find Vitality in More. You can change your dock anytime.</Text>
            <Button label={busy ? 'Saving…' : 'Go to Today'} disabled={busy} onPress={() => void finish({
              ...draft, goal: draft.mode === 'action' || routineMode ? '' : draft.goal, routine: routineMode ? draft.routine : '',
            })} />
            <Button label="Explore first" secondary disabled={busy} onPress={() => void finish({ ...emptyDraft, pinVitality: draft.pinVitality })} />
          </>
        ) : error ? <Button label="Retry" onPress={() => void load()} /> : <Skeleton height={160} />}
        {__DEV__ ? (
          <View style={{ marginTop: SPACE.md, borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 14, gap: 10 }}>
            <Pressable
              accessibilityLabel="QA personas"
              accessibilityState={{ expanded: qaOpen }}
              onPress={() => setQaOpen(open => !open)}
              style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <Text variant="itemTitle" style={{ color: COLORS.text }}>QA personas (dev only)</Text>
              <Text variant="caption" style={{ color: COLORS.muted }}>{qaOpen ? 'Hide' : 'Show'}</Text>
            </Pressable>
            {qaOpen ? (
              <>
                <Text variant="caption" style={{ color: COLORS.muted }}>
                  Tap a persona to prefill this onboarding screen, or jump straight into its full multi-day demo state.
                </Text>
                <View style={{ gap: 8 }}>
                  {QA_PERSONAS.filter(persona => persona.id !== 'fresh').map(persona => {
                    const selected = selectedQaId === persona.id;
                    return (
                      <View key={persona.id} style={{ borderRadius: RADII.row, borderWidth: 1, borderColor: selected ? COLORS.accentBorder : COLORS.border, backgroundColor: selected ? COLORS.selectedSurface : COLORS.surface2, padding: 10, gap: 8 }}>
                        <View>
                          <Text variant="itemTitle" style={{ color: selected ? COLORS.accent : COLORS.text }}>{persona.label}</Text>
                          <Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{persona.summary}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Button label="Prefill form" secondary disabled={busy} onPress={() => void prefillPersona(persona)} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button label="Seed → Today" secondary disabled={busy} onPress={() => void jumpToSeededPersona(persona)} />
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
                <View style={{ gap: 8, marginTop: 4 }}>
                  <Button label="Clear draft (blank onboarding)" secondary disabled={busy} onPress={() => void prefillPersona(QA_PERSONAS[0]!)} />
                  <Button label="Open my real data" secondary disabled={busy} onPress={() => void openRealData()} />
                </View>
              </>
            ) : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
