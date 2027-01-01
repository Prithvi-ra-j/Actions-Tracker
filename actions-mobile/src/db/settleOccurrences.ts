import { localDateStr, parseLocalDate, subtractDays } from '../core/dateHelpers';
import type { SQLiteDatabase } from 'expo-sqlite';
import { actionCreatedDate, applyInactivePeriod, createOccurrenceRecord, isActionDue, settlePastOccurrences } from '../core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, HabitRecord, OccurrenceRecord, SettingRecord } from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

function collectRestDates(settings: { key: string; value: unknown }[], occurrences: readonly OccurrenceRecord[]): Set<string> {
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
 * unticked occurrences past grace as unrecorded.
 */
export async function syncAndSettleHabitOccurrences(today = localDateStr(), database?: SQLiteDatabase, recentOnly = false): Promise<{
  habits: HabitRecord[];
  occurrences: OccurrenceRecord[];
  restDates: Set<string>;
}> {
  const db = database ?? await getDatabase();
  const cutoff = subtractDays(today, 60);
  const readOccurrences = async () => recentOnly
    ? (await db.getAllAsync<{ data: string }>(
      `SELECT data FROM habitOccurrences WHERE scheduledFor >= ? AND scheduledFor <= ?
       UNION ALL
       SELECT data FROM habitOccurrences WHERE status = 'expected' AND scheduledFor < ?`,
      cutoff, today, cutoff,
    )).map(row => JSON.parse(row.data) as OccurrenceRecord)
    : occurrencesRepository.readAll(db);
  const readSettings = async (connection = db) => (await connection.getAllAsync<{ data: string }>(
    "SELECT data FROM settings WHERE key = 'restDay' OR key GLOB 'restDay:*'",
  )).map(row => JSON.parse(row.data) as SettingRecord);
  const [habits, existingOccurrences, settings] = await Promise.all([
    habitsRepository.readAll(db),
    readOccurrences(),
    readSettings(),
  ]);
  const restDates = collectRestDates(settings, existingOccurrences);
  const byHabit = new Map(habits.map(habit => [habit.id, habit]));
  const displayOccurrences = (items: OccurrenceRecord[]) =>
    items.map(item => applyInactivePeriod(item, byHabit.get(item.habitId)));

  const existingKeys = new Set(
    existingOccurrences.map(occ => `${occ.habitId}|${occ.scheduledFor.slice(0, 10)}`),
  );

  // Ensure due occurrences for today and the 2-day grace window (daysAgo = 0, 1, 2)
  const newGraceOccurrences: OccurrenceRecord[] = [];
  for (const habit of habits) {
    if (habit.status !== 'active' && !habit.inactivePeriods?.some(period => !period.until)) continue;
    const createdDate = actionCreatedDate(habit) ?? today;
    const scheduleStart = !habit.scheduleRevisions?.length && habit.scheduleChangedAt && parseLocalDate(habit.scheduleChangedAt)
      ? habit.scheduleChangedAt
      : createdDate;
    for (const daysAgo of [0, 1, 2]) {
      const date = subtractDays(today, daysAgo);
      if (date < createdDate || (daysAgo > 0 && date < scheduleStart)) continue;
      if (existingKeys.has(`${habit.id}|${date}`)) continue;
      if (!isActionDue(habit, date)) continue;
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

  // Keep unrecorded opportunities distinct from explicit misses.
  const { updates, creates } = settlePastOccurrences({
    habits,
    occurrences: existingOccurrences,
    restDates,
    today,
  });

  if (!newGraceOccurrences.length && !updates.length && !creates.length) {
    return { habits, occurrences: displayOccurrences(existingOccurrences), restDates };
  }
  const originals = new Map(existingOccurrences.map(item => [item.id, item]));
  await db.withExclusiveTransactionAsync(async transaction => {
    const currentHabits = new Map((await habitsRepository.readAll(transaction)).map(habit => [habit.id, habit]));
    const currentRestDates = collectRestDates(await readSettings(transaction), existingOccurrences);
    for (const item of [...newGraceOccurrences, ...creates]) {
      const habit = currentHabits.get(item.habitId);
      if (!habit || (habit.status !== 'active' && !habit.inactivePeriods?.some(period => !period.until))) continue;
      if (!isActionDue(habit, item.scheduledFor)) continue;
      const current = await occurrencesRepository.read(transaction, item.id);
      if (!current) {
        await occurrencesRepository.write(transaction, currentRestDates.has(item.scheduledFor)
          ? { ...item, status: 'excused', reason: 'rest_day' } : item);
      }
    }
    for (const item of updates) {
      const current = await occurrencesRepository.read(transaction, item.id);
      if (JSON.stringify(current) === JSON.stringify(originals.get(item.id))) {
        if (item.reason !== 'rest_day' || currentRestDates.has(item.scheduledFor)) {
          await occurrencesRepository.write(transaction, item);
        }
      }
    }
  });
  markSnapshotDirty(db);
  const refreshed = await readOccurrences();
  return { habits, occurrences: displayOccurrences(refreshed), restDates: collectRestDates(await readSettings(), refreshed) };
}
