import { localDateStr } from '../core/dateHelpers';
import { settingsRepository } from './launchRepositories';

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
const MAX_ENTRIES = 300;

async function readLog(): Promise<FunnelEntry[]> {
  try {
    const record = await settingsRepository.getById(STORAGE_KEY);
    if (!Array.isArray(record?.value)) return [];
    return record.value.filter(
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
  try {
    const existing = await readLog();
    const now = new Date();
    const entry: FunnelEntry = {
      event,
      at: now.toISOString(),
      date: localDateStr(now),
      ...(meta ? { meta: meta.slice(0, 48) } : {}),
    };
    const next = [...existing, entry].slice(-MAX_ENTRIES);
    await settingsRepository.create({ id: STORAGE_KEY, key: STORAGE_KEY, value: next });
  } catch {
    // Non-critical local telemetry must never disrupt user actions.
  }
}

export async function logAppOpenedToday(): Promise<void> {
  try {
    const today = localDateStr();
    const existing = await readLog();
    if (existing.some(item => item.event === 'app_opened_day' && item.date === today)) return;
    await logFunnelEvent('app_opened_day');
  } catch {
    // Ignore telemetry failures.
  }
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
  const openedDates = new Set(entries.filter(item => item.event === 'app_opened_day').map(item => item.date));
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
    firstActionCompleted: entries.some(item => item.event === 'first_action_completed'),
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

export async function clearFunnelLog(): Promise<void> {
  await settingsRepository.create({ id: STORAGE_KEY, key: STORAGE_KEY, value: [] });
}
