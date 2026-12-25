import { localDateStr } from '../core/dateHelpers';
import { goalActionRelation } from './goalPlanning';
import { appMetaRepository, goalsRepository, habitsRepository, relationsRepository, settingsRepository } from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

export type OnboardingDraft = {
  goal: string;
  why: string;
  action: string;
  repeat: boolean;
};

const DRAFT_KEY = 'onboardingDraft';
export const ONBOARDING_ARRIVAL_KEY = 'onboardingArrivalNotice';

export async function loadOnboardingDraft(): Promise<OnboardingDraft> {
  const record = await settingsRepository.getById(DRAFT_KEY);
  const value = record?.value;
  const draft = value && typeof value === 'object'
    ? value as Partial<OnboardingDraft> & { habitName?: unknown }
    : null;
  return {
    goal: typeof draft?.goal === 'string' ? draft.goal : '',
    why: typeof draft?.why === 'string' ? draft.why : '',
    action: typeof draft?.action === 'string' ? draft.action : typeof draft?.habitName === 'string' ? draft.habitName : '',
    repeat: draft?.repeat === true,
  };
}

export async function saveOnboardingDraft(draft: OnboardingDraft): Promise<void> {
  await settingsRepository.update({ id: DRAFT_KEY, key: DRAFT_KEY, value: draft });
}

export async function commitOnboarding(draft: OnboardingDraft): Promise<void> {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const onboarded = await transaction.getFirstAsync("SELECT key FROM appMeta WHERE key = 'onboarded'");
    if (onboarded) return;
    const now = new Date().toISOString();
    const goalId = 'onboarding_goal';
    const actionId = 'onboarding_action';
    if (draft.goal.trim()) {
      await goalsRepository.write(transaction, {
        id: goalId, title: draft.goal.trim(), why: draft.why.trim(),
        domain: '', dimensionIds: [], status: 'active',
      });
    }
    if (draft.action.trim()) {
      await habitsRepository.write(transaction, {
        id: actionId, name: draft.action.trim(), status: 'active', domain: '', createdAt: now,
        frequency: { type: 'daily' },
        reminderEnabled: false,
        ...(draft.repeat ? {} : { oneOffDate: localDateStr() }),
      });
      if (draft.goal.trim()) await relationsRepository.write(transaction, goalActionRelation(goalId, actionId));
      await settingsRepository.write(transaction, {
        id: ONBOARDING_ARRIVAL_KEY, key: ONBOARDING_ARRIVAL_KEY, value: 'ready',
      });
    }
    await appMetaRepository.write(transaction, { id: 'onboarded', key: 'onboarded', value: true });
    await appMetaRepository.write(transaction, { id: 'onboardedAt', key: 'onboardedAt', value: now });
    await transaction.runAsync('DELETE FROM settings WHERE key = ?', DRAFT_KEY);
  });
  markSnapshotDirty(db);
}
