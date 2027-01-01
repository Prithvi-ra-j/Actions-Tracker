import { localDateStr, addDays } from '../core/dateHelpers';
import { settingsRepository, type OccurrenceRecord } from './launchRepositories';
import { getDatabase } from './sqlite';

const STATE_KEY = 'reminderDeliveryState';
export const REMINDER_HORIZON_DAYS = 7;
export const DEFAULT_DAILY_REMINDER_LIMIT = 3;
export const MAX_DAILY_REMINDER_LIMIT = 6;

export type ReminderDeliveryState = {
  pending: { habitId: string; at: number }[];
  unanswered: Record<string, number>;
};

export async function readReminderDeliveryState(): Promise<ReminderDeliveryState> {
  const value = (await settingsRepository.getById(STATE_KEY))?.value as Partial<ReminderDeliveryState> | undefined;
  const pending = Array.isArray(value?.pending) ? value.pending.filter(item =>
    item && typeof item.habitId === 'string' && Number.isFinite(item.at),
  ) : [];
  const unanswered = Object.fromEntries(Object.entries(value?.unanswered ?? {}).filter(([, count]) =>
    Number.isInteger(count) && count >= 1 && count <= 3,
  ));
  return { pending, unanswered };
}

export async function saveReminderDeliveryState(value: ReminderDeliveryState) {
  const db = await getDatabase();
  await settingsRepository.write(db, { id: STATE_KEY, key: STATE_KEY, value });
}

export async function readReminderCalendar(now: Date, state: ReminderDeliveryState) {
  const today = localDateStr(now);
  const first = state.pending.reduce((start, item) => {
    const date = localDateStr(new Date(item.at));
    return date < start ? date : start;
  }, today);
  const last = addDays(today, REMINDER_HORIZON_DAYS - 1);
  const db = await getDatabase();
  const [rows, dates, legacyRest, limitSetting] = await Promise.all([
    db.getAllAsync<{ habitId: string; scheduledFor: string; status: OccurrenceRecord['status'] }>(
      'SELECT habitId, scheduledFor, status FROM habitOccurrences WHERE scheduledFor BETWEEN ? AND ?', first, last,
    ),
    db.getAllAsync<{ key: string }>(
      "SELECT key FROM settings WHERE key BETWEEN ? AND ? AND json_extract(data, '$.value') IN (1, 'true')",
      `restDay:${first}`, `restDay:${last}`,
    ),
    settingsRepository.read(db, 'restDay'),
    settingsRepository.read(db, 'reminderDailyLimit'),
  ]);
  const rest = new Set(dates.map(row => row.key.slice('restDay:'.length)));
  if (typeof legacyRest?.value === 'string') rest.add(legacyRest.value);
  const closed = new Map<string, 'completed' | 'excused'>();
  for (const row of rows) {
    const key = JSON.stringify([row.habitId, row.scheduledFor]);
    if (row.status === 'completed' || (row.status === 'excused' && !closed.has(key))) {
      closed.set(key, row.status);
    }
  }
  const value = limitSetting?.value;
  const dailyLimit = typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DAILY_REMINDER_LIMIT
    ? value : DEFAULT_DAILY_REMINDER_LIMIT;
  return { closed, rest, dailyLimit };
}
