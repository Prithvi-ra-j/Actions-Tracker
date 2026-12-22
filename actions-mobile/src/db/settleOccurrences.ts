import { localDateStr, parseLocalDate, subtractDays } from '../core/dateHelpers';
import { createOccurrenceRecord, isHabitDue, settlePastOccurrences } from '../core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, settingsRepository, HabitRecord, OccurrenceRecord } from './launchRepositories';

export function collectRestDates(settings: { key: string; value: unknown }[], occurrences: readonly OccurrenceRecord[]): Set<string> {
  const restDates = new Set<string>();
  for (const occ of occurrences) {
    if (occ.status === 'excused' && occ.reason === 'rest_day') {
      restDates.add(occ.scheduledFor.slice(0, 10));
    }
  }
  for (const setting of settings) {
    if (setting.key === 'restDay' && typeof setting.value === 'string' && parseLocalDate(setting.value)) {
      restDates.add(setting.value);
    }
    if (setting.key.startsWith('restDay:') && (setting.value === true || setting.value === 'true')) {
      const date = setting.key.slice('restDay:'.length);
      if (parseLocalDate(date)) restDates.add(date);
    }
  }
  return restDates;
}

/**
 * Ensures due occurrences exist for today and the 2-day grace window, and settles
 * unticked occurrences strictly past grace (`>= 3` days late) as `'missed'`.
 */
export async function syncAndSettleHabitOccurrences(today = localDateStr()): Promise<{
  habits: HabitRecord[];
  occurrences: OccurrenceRecord[];
  restDates: Set<string>;
}> {
  const [habits, existingOccurrences, settings] = await Promise.all([
    habitsRepository.getAll(),
    occurrencesRepository.getAll(),
    settingsRepository.getAll(),
  ]);
  const restDates = collectRestDates(settings, existingOccurrences);

  const existingKeys = new Set(
    existingOccurrences.map(occ => `${occ.habitId}|${occ.scheduledFor.slice(0, 10)}`),
  );

  // Ensure due occurrences for today and the 2-day grace window (daysAgo = 0, 1, 2)
  const newGraceOccurrences: OccurrenceRecord[] = [];
  for (const habit of habits.filter(item => item.status === 'active')) {
    const createdDate = habit.createdAt && Number.isFinite(Date.parse(habit.createdAt))
      ? localDateStr(new Date(habit.createdAt))
      : today;
    const scheduleStart = habit.scheduleChangedAt && parseLocalDate(habit.scheduleChangedAt)
      ? habit.scheduleChangedAt
      : createdDate;
    for (const daysAgo of [0, 1, 2]) {
      const date = subtractDays(today, daysAgo);
      if (daysAgo > 0 && (date < createdDate || date < scheduleStart)) continue;
      if (existingKeys.has(`${habit.id}|${date}`)) continue;
      const dayOfWeek = parseLocalDate(date)!.getDay();
      if (!isHabitDue(habit.frequency, dayOfWeek)) continue;
      const isRest = restDates.has(date);
      newGraceOccurrences.push(createOccurrenceRecord({
        habitId: habit.id,
        scheduledFor: date,
        status: isRest ? 'excused' : 'expected',
        reason: isRest ? 'rest_day' : undefined,
      }) as OccurrenceRecord);
      existingKeys.add(`${habit.id}|${date}`);
    }
  }

  // Settle past occurrences strictly older than the 2-day grace window as `'missed'`
  const { updates, creates } = settlePastOccurrences({
    habits,
    occurrences: existingOccurrences,
    restDates,
    today,
  });

  for (const occ of newGraceOccurrences) await occurrencesRepository.create(occ);
  for (const occ of updates) await occurrencesRepository.update(occ);
  for (const occ of creates) await occurrencesRepository.create(occ as OccurrenceRecord);

  const allOccurrences = newGraceOccurrences.length || updates.length || creates.length
    ? await occurrencesRepository.getAll()
    : existingOccurrences;

  return { habits, occurrences: allOccurrences, restDates };
}
