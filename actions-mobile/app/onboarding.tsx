import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  commitOnboarding, loadOnboardingDraft, saveOnboardingDraft,
} from '../src/db/onboardingCommit';
import type { OnboardingDraft } from '../src/db/onboardingCommit';
import { prepareHabitReminders, syncHabitReminders } from '../src/native/notifications';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { PlanningField, planningStyles as styles } from '../src/ui/PlanningForm';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

const emptyDraft = { goal: '', why: '', action: '', repeat: false };

export default function OnboardingScreen() {
  const [draft, setDraft] = useState<OnboardingDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
      if (accepted.action.trim() && accepted.repeat && accepted.reminder) void syncHabitReminders().catch(() => undefined);
      router.replace('/(tabs)/today');
    } catch {
      setError('Could not save your plan. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const routineMode = draft?.mode === 'routine';
  return (
    <Screen>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.display}>Make progress on what matters to you.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
        {draft ? (
          <>
            <Button label={routineMode ? 'Start with a goal instead' : 'Start with a routine instead'} secondary disabled={busy} onPress={() => update({ mode: routineMode ? 'goal' : 'routine' })} />
            {routineMode ? (
              <PlanningField label="Routine name (optional)" value={draft.routine ?? ''} onChangeText={routine => update({ routine })} maxLength={120} editable={!busy} />
            ) : (
              <>
                <PlanningField label="What would you like to work toward?" value={draft.goal} onChangeText={goal => update({ goal })} maxLength={120} editable={!busy} />
                {draft.goal.trim() ? <PlanningField label="Why it matters (optional)" value={draft.why} onChangeText={why => update({ why })} maxLength={500} editable={!busy} /> : null}
              </>
            )}
            <PlanningField label="Your first action (optional)" value={draft.action} onChangeText={action => update({ action })} maxLength={120} editable={!busy} />
            {draft.action.trim() ? <Button label={draft.repeat ? 'Schedule · Daily' : 'Schedule · Today only'} secondary disabled={busy} onPress={() => update({ repeat: !draft.repeat })} /> : null}
            {draft.repeat && draft.action.trim() ? <Button label={`8:00 AM reminder · ${draft.reminder ? 'On' : 'Off'}`} secondary disabled={busy} onPress={() => update({ reminder: !draft.reminder })} /> : null}
            <Button label={busy ? 'Saving…' : 'Go to Today'} disabled={busy} onPress={() => void finish({
              ...draft, goal: routineMode ? '' : draft.goal, routine: routineMode ? draft.routine : '',
            })} />
            {draft.goal.trim() || draft.routine?.trim() || draft.action.trim() ? <Button label="Explore first" secondary disabled={busy} onPress={() => void finish(emptyDraft)} /> : null}
          </>
        ) : error ? <Button label="Retry" onPress={() => void load()} /> : <Skeleton height={160} />}
      </View>
    </Screen>
  );
}
