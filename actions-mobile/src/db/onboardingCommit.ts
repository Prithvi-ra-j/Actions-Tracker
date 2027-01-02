import { localDateStr } from '../core/dateHelpers';
import { goalActionRelation } from './goalPlanning';
import { appMetaRepository, goalsRepository, habitsRepository, relationsRepository, settingsRepository } from './launchRepositories';
import { routinesRepository } from './routinePlanning';
import { getDatabase, markSnapshotDirty } from './sqlite';
import { workspacePreferenceRecord } from './workspacePreferences';

export type OnboardingDraft = {
  goal: string;
  why: string;
  action: string;
  repeat: boolean;
  routine?: string;
  reminder?: boolean;
  reminderTime?: string;
  pinVitality?: boolean;
  mode?: 'goal' | 'routine' | 'action';
};

const DRAFT_KEY = 'onboardingDraft';
export const ONBOARDING_ARRIVAL_KEY = 'onboardingArrivalNotice';

function reminderTimeOrDefault(value: unknown): string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '08:00';
}

export async function loadOnboardingDraft(): Promise<OnboardingDraft> {
  const record = await settingsRepository.read(await getDatabase(), DRAFT_KEY);
  const value = record?.value;
  const draft = value && typeof value === 'object'
    ? value as Partial<OnboardingDraft> & { habitName?: unknown }
    : null;
  return {
    goal: typeof draft?.goal === 'string' ? draft.goal : '',
    why: typeof draft?.why === 'string' ? draft.why : '',
    action: typeof draft?.action === 'string' ? draft.action : typeof draft?.habitName === 'string' ? draft.habitName : '',
    repeat: draft?.repeat === true,
    routine: typeof draft?.routine === 'string' ? draft.routine : '',
    reminder: draft?.reminder === true,
    ...(typeof draft?.reminderTime === 'string' ? { reminderTime: reminderTimeOrDefault(draft.reminderTime) } : {}),
    ...(typeof draft?.pinVitality === 'boolean' ? { pinVitality: draft.pinVitality } : {}),
    mode: draft?.mode === 'action' ? 'action' : draft?.mode === 'routine'
      || (draft?.mode === undefined && typeof draft?.routine === 'string' && draft.routine.trim()) ? 'routine' : 'goal',
  };
}

export async function saveOnboardingDraft(draft: OnboardingDraft): Promise<void> {
  const db = await getDatabase();
  let saved = false;
  await db.withExclusiveTransactionAsync(async transaction => {
    if (await appMetaRepository.read(transaction, 'onboarded')) return;
    await settingsRepository.write(transaction, { id: DRAFT_KEY, key: DRAFT_KEY, value: draft });
    saved = true;
  });
  if (saved) markSnapshotDirty(db);
}

export async function commitOnboarding(draft: OnboardingDraft): Promise<void> {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const onboarded = await transaction.getFirstAsync("SELECT key FROM appMeta WHERE key = 'onboarded'");
    if (onboarded) return;
    const now = new Date().toISOString();
    const goalId = 'onboarding_goal';
    const actionId = 'onboarding_action';
    const routine = draft.routine?.trim();
    const action = draft.action.trim();
    const goal = draft.goal.trim();
    const hasGoal = !routine && Boolean(goal);
    const reminder = draft.repeat && draft.reminder === true;
    const date = localDateStr();
    if (hasGoal) {
      await goalsRepository.write(transaction, {
        id: goalId, title: goal, why: draft.why.trim(),
        domain: '', dimensionIds: [], status: 'active',
      });
    }
    if (routine) {
      await routinesRepository.write(transaction, {
        id: 'onboarding_routine', title: routine, actionIds: action ? [actionId] : [], status: 'active',
      });
    }
    if (action) {
      await habitsRepository.write(transaction, {
        id: actionId, name: action, status: 'active', domain: '', createdAt: now, createdLocalDate: date,
        frequency: { type: 'daily' },
        reminderEnabled: reminder,
        ...(reminder ? { reminderTime: reminderTimeOrDefault(draft.reminderTime) } : {}),
        ...(draft.repeat ? {} : { oneOffDate: date }),
      });
      if (hasGoal) await relationsRepository.write(transaction, goalActionRelation(goalId, actionId));
      if (reminder) await settingsRepository.write(transaction, { id: 'remindersEnabled', key: 'remindersEnabled', value: true });
      await settingsRepository.write(transaction, {
        id: ONBOARDING_ARRIVAL_KEY, key: ONBOARDING_ARRIVAL_KEY, value: 'ready',
      });
    }
    await settingsRepository.write(transaction, workspacePreferenceRecord(draft.pinVitality === true));
    await appMetaRepository.write(transaction, { id: 'onboarded', key: 'onboarded', value: true });
    await appMetaRepository.write(transaction, { id: 'onboardedAt', key: 'onboardedAt', value: now });
    await transaction.runAsync('DELETE FROM settings WHERE key = ?', DRAFT_KEY);
  });
  markSnapshotDirty(db);
}
