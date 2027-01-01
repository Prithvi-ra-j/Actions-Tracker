import { localDateStr } from '../core/dateHelpers';
import { recordBackendOp } from '../core/flightRecorder';
import { getDatabase, markSnapshotDirty } from './sqlite';

export type FunnelEventName =
  | 'onboarding_started'
  | 'onboarding_beat_completed'
  | 'onboarding_finished'
  | 'first_action_completed'
  | 'reminder_opted_in'
  | 'app_opened_day'
  | 'tab_opened'
  | 'quick_log_saved'
  | 'habit_completed'
  | 'tiny_completed'
  | 'rest_day_tapped'
  | 'undo_tapped'
  | 'recap_shared'
  | 'milestone_reached';

export type FunnelEntry = {
  event: FunnelEventName;
  at: string;
  date: string;
  meta?: string;
};

const STORAGE_KEY = 'productFunnelLog';
const DAILY_PREFIX = 'productFunnelLog:';

async function readLog(): Promise<FunnelEntry[]> {
  try {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ value: string }>(`
      SELECT value.value FROM settings, json_each(settings.data, '$.value') AS value
      WHERE settings.key = ? OR settings.key GLOB ?
    `, STORAGE_KEY, `${DAILY_PREFIX}*`);
    return rows.flatMap(row => {
      try { return [JSON.parse(row.value) as unknown]; } catch { return []; }
    }).filter(
      (item): item is FunnelEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as FunnelEntry).event === 'string' &&
        typeof (item as FunnelEntry).at === 'string' &&
        typeof (item as FunnelEntry).date === 'string',
    );
  } catch {
    return [];
  }
}

export async function logFunnelEvent(event: FunnelEventName, meta?: string): Promise<void> {
  const now = new Date();
  try {
    const db = await getDatabase();
    const entry: FunnelEntry = {
      event,
      at: now.toISOString(),
      date: localDateStr(now),
      ...(meta ? { meta: meta.slice(0, 48) } : {}),
    };
    const key = `${DAILY_PREFIX}${entry.date}`;
    const oncePerDay = event === 'app_opened_day' ? 1 : 0;
    const result = await db.runAsync(`
      INSERT INTO settings (key, data)
      SELECT ?, ?
      WHERE ? = 0 OR NOT EXISTS (
        SELECT 1 FROM settings, json_each(settings.data, '$.value') AS item
        WHERE settings.key = ? AND item.type = 'object'
          AND json_extract(item.value, '$.event') = 'app_opened_day'
          AND json_extract(item.value, '$.date') = ?
      )
      ON CONFLICT(key) DO UPDATE SET data = json_insert(settings.data, '$.value[#]', json(?))
      WHERE ? = 0 OR NOT EXISTS (
        SELECT 1 FROM json_each(settings.data, '$.value') AS item
        WHERE item.type = 'object' AND json_extract(item.value, '$.event') = 'app_opened_day'
      )
    `, key, JSON.stringify({ id: key, key, value: [entry] }), oncePerDay, STORAGE_KEY, entry.date,
    JSON.stringify(entry), oncePerDay);
    if (result.changes > 0) markSnapshotDirty(db);
  } catch {
    recordBackendOp('record_funnel_event', Date.now() - now.getTime(), false);
  }
}

export async function logAppOpenedToday(): Promise<void> {
  await logFunnelEvent('app_opened_day');
}

export type FunnelSummary = {
  totalEvents: number;
  activeDays: number;
  firstDate: string | null;
  lastDate: string | null;
  onboardingCompleted: boolean;
  firstActionCompleted: boolean;
  reminderOptedIn: boolean;
  completions: number;
  tinyCompletions: number;
  restDays: number;
  quickLogs: number;
  undoCount: number;
  undoRatePct: number;
  recapsShared: number;
  topTabs: { tab: string; opens: number }[];
};

export async function summarizeFunnelLog(): Promise<FunnelSummary> {
  const entries = await readLog();
  const openedDates = new Set(entries.map(item => item.date));
  const tabCounts = new Map<string, number>();
  for (const item of entries) {
    if (item.event === 'tab_opened' && item.meta) {
      tabCounts.set(item.meta, (tabCounts.get(item.meta) ?? 0) + 1);
    }
  }
  const completions = entries.filter(item => item.event === 'habit_completed' || item.event === 'tiny_completed').length;
  const undoCount = entries.filter(item => item.event === 'undo_tapped').length;
  const sortedDates = [...entries.map(item => item.date)].sort();
  return {
    totalEvents: entries.length,
    activeDays: openedDates.size,
    firstDate: sortedDates[0] ?? null,
    lastDate: sortedDates[sortedDates.length - 1] ?? null,
    onboardingCompleted: entries.some(item => item.event === 'onboarding_finished'),
    firstActionCompleted: entries.some(item => item.event === 'first_action_completed') || completions > 0,
    reminderOptedIn: entries.some(item => item.event === 'reminder_opted_in'),
    completions,
    tinyCompletions: entries.filter(item => item.event === 'tiny_completed').length,
    restDays: entries.filter(item => item.event === 'rest_day_tapped').length,
    quickLogs: entries.filter(item => item.event === 'quick_log_saved').length,
    undoCount,
    undoRatePct: completions > 0 ? Math.round((undoCount / completions) * 100) : 0,
    recapsShared: entries.filter(item => item.event === 'recap_shared').length,
    topTabs: [...tabCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([tab, opens]) => ({ tab, opens })),
  };
}
