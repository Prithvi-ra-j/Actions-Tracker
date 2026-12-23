import { completeOccurrence, createOccurrenceRecord } from '../core/occurrenceEngine';
import { localDateStr } from '../core/dateHelpers';
import { GROWTH_AREAS, GrowthAreaKey } from '../data/growthAreas';
import {
  appMetaRepository,
  axisConfigRepository,
  habitsRepository,
  occurrencesRepository,
  settingsRepository,
  OccurrenceRecord,
} from './launchRepositories';
import { logFunnelEvent } from './funnelLog';

export type OnboardingDraft = {
  step: 0 | 1 | 2 | 3;
  selectedAreas: GrowthAreaKey[];
  habitName: string;
  domain: GrowthAreaKey;
  timeSlot: string;
  tinyVersion: string;
  firstWinVersion: 'full' | 'tiny' | null;
};

export const ONBOARDING_DRAFT_KEY = 'onboardingDraft';
export const ONBOARDING_ARRIVAL_KEY = 'onboardingArrivalNotice';

export async function loadOnboardingDraft(): Promise<OnboardingDraft | null> {
  try {
    const record = await settingsRepository.getById(ONBOARDING_DRAFT_KEY);
    const value = record?.value;
    if (!value || typeof value !== 'object') return null;
    const draft = value as Partial<OnboardingDraft>;
    if (!Array.isArray(draft.selectedAreas) || typeof draft.habitName !== 'string') return null;
    return {
      step: draft.step === 1 || draft.step === 2 || draft.step === 3 ? draft.step : 0,
      selectedAreas: draft.selectedAreas.filter((item): item is GrowthAreaKey => typeof item === 'string'),
      habitName: draft.habitName,
      domain: (draft.domain ?? 'body') as GrowthAreaKey,
      timeSlot: typeof draft.timeSlot === 'string' ? draft.timeSlot : '07:30',
      tinyVersion: typeof draft.tinyVersion === 'string' ? draft.tinyVersion : 'Start for two minutes',
      firstWinVersion: draft.firstWinVersion === 'full' || draft.firstWinVersion === 'tiny' ? draft.firstWinVersion : null,
    };
  } catch {
    return null;
  }
}

export async function saveOnboardingDraft(draft: OnboardingDraft): Promise<void> {
  try {
    await settingsRepository.create({
      id: ONBOARDING_DRAFT_KEY,
      key: ONBOARDING_DRAFT_KEY,
      value: draft,
    });
  } catch {
    // Draft autosave is best-effort.
  }
}

export type CommitOnboardingInput = {
  selectedAreas: GrowthAreaKey[];
  habitName: string;
  domain: GrowthAreaKey;
  timeSlot: string;
  tinyVersion: string;
  firstWinVersion: 'full' | 'tiny' | null;
  remindersEnabled: boolean;
};

export async function commitOnboarding(input: CommitOnboardingInput): Promise<{ habitId: string; occurrenceId: string }> {
  const nowIso = new Date().toISOString();
  const today = localDateStr();
  const habitId = `habit_${Date.now()}`;
  const validDomain = GROWTH_AREAS.some(area => area.key === input.domain && !area.comingSoon)
    ? input.domain
    : 'body';
  const cleanName = input.habitName.trim() || 'Morning walk';
  const cleanTiny = input.tinyVersion.trim() || 'Take the first small step';

  for (const area of GROWTH_AREAS) {
    await axisConfigRepository.create({
      id: `axis_${area.key}`,
      key: area.key,
      enabled: !area.comingSoon && input.selectedAreas.includes(area.key),
      ...(area.comingSoon ? { comingSoon: true } : {}),
    });
  }

  await habitsRepository.create({
    id: habitId,
    name: cleanName,
    createdAt: nowIso,
    domain: validDomain,
    status: 'active',
    frequency: { type: 'daily' },
    tinyVersion: cleanTiny,
    reminderEnabled: input.remindersEnabled,
    reminderTime: input.timeSlot,
  });

  const baseOccurrence = createOccurrenceRecord({
    habitId,
    scheduledFor: today,
    status: 'expected',
  }) as OccurrenceRecord;

  const finalOccurrence = input.firstWinVersion
    ? completeOccurrence(
        baseOccurrence,
        { primary: validDomain },
        input.firstWinVersion,
        cleanTiny,
        nowIso,
      )
    : baseOccurrence;

  await occurrencesRepository.create(finalOccurrence);
  await appMetaRepository.create({ id: 'onboarded', key: 'onboarded', value: true });
  await appMetaRepository.create({ id: 'onboardedAt', key: 'onboardedAt', value: nowIso });
  await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value: input.remindersEnabled });
  await settingsRepository.create({
    id: ONBOARDING_ARRIVAL_KEY,
    key: ONBOARDING_ARRIVAL_KEY,
    value: input.firstWinVersion ? 'logged' : 'ready',
  });
  await settingsRepository.delete(ONBOARDING_DRAFT_KEY).catch(() => undefined);

  await logFunnelEvent('onboarding_finished', input.firstWinVersion ? 'first_win' : 'skipped_win');
  if (input.firstWinVersion) {
    await logFunnelEvent('first_action_completed', input.firstWinVersion);
    await logFunnelEvent(input.firstWinVersion === 'tiny' ? 'tiny_completed' : 'habit_completed', 'onboarding');
  }
  if (input.remindersEnabled) {
    await logFunnelEvent('reminder_opted_in', input.timeSlot);
  }

  return { habitId, occurrenceId: finalOccurrence.id };
}
