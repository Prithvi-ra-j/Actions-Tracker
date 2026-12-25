import { localDateStr, parseLocalDate } from '../core/dateHelpers';
import { createOccurrenceRecord } from '../core/occurrenceEngine';
import { occurrencesRepository, settingsRepository } from './launchRepositories';
import type { OccurrenceRecord } from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

export async function changePlannedActions(ids: readonly string[], change: 'skip' | { moveTo: string }) {
  const nextDay = change === 'skip' ? null : change.moveTo;
  if (nextDay !== null && (!parseLocalDate(nextDay) || nextDay <= localDateStr())) {
    throw new Error('Choose a future date.');
  }
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const restDay = nextDay ? await settingsRepository.read(transaction, 'restDay:' + nextDay) : null;
    if (restDay?.value === true) throw new Error('Choose a day without planned rest.');
    for (const id of ids) {
      const current = await occurrencesRepository.read(transaction, id);
      if (!current || (current.status !== 'expected' && current.status !== 'unknown')) continue;
      if (nextDay) {
        const existing = await transaction.getFirstAsync<{ data: string }>(
          'SELECT data FROM habitOccurrences WHERE habitId = ? AND scheduledFor = ?',
          current.habitId, nextDay,
        );
        if (existing && (JSON.parse(existing.data) as OccurrenceRecord).status !== 'expected') {
          throw new Error('There is already a recorded check-in on that day.');
        }
        if (!existing) {
          await occurrencesRepository.write(transaction, createOccurrenceRecord({
            habitId: current.habitId, scheduledFor: nextDay, status: 'expected', reason: 'rescheduled',
          }));
        }
      }
      await occurrencesRepository.write(transaction, {
        ...current, status: nextDay ? 'excused' : 'missed',
        reason: nextDay ? 'parked' : 'skipped',
        ...(nextDay ? { rescheduledTo: nextDay } : {}),
      });
    }
  });
  markSnapshotDirty(db);
}

export async function setActionRestDay(date: string, resting: boolean) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const datedKey = 'restDay:' + date;
    if (resting) {
      await settingsRepository.write(transaction, { id: 'restDay', key: 'restDay', value: date });
      await settingsRepository.write(transaction, { id: datedKey, key: datedKey, value: true });
    } else {
      const latest = await settingsRepository.read(transaction, 'restDay');
      if (latest?.value === date) await settingsRepository.remove(transaction, 'restDay');
      await settingsRepository.remove(transaction, datedKey);
      await settingsRepository.remove(transaction, 'restReason:' + date);
    }
    const rows = await transaction.getAllAsync<{ data: string }>(
      'SELECT data FROM habitOccurrences WHERE scheduledFor = ?',
      date,
    );
    for (const row of rows) {
      const current = JSON.parse(row.data) as OccurrenceRecord;
      if (resting && (current.status === 'expected' || current.status === 'unknown')) {
        await occurrencesRepository.write(transaction, { ...current, status: 'excused', reason: 'rest_day' });
      } else if (!resting && current.status === 'excused' && current.reason === 'rest_day') {
        await occurrencesRepository.write(transaction, { ...current, status: 'expected', reason: null });
      }
    }
  });
  markSnapshotDirty(db);
}
