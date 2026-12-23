import type { HabitRecord, OccurrenceRecord } from '../db/launchRepositories';

export type TodayMetrics = {
  scheduledCount: number;
  completedCount: number;
  allDone: boolean;
  openScheduled: (HabitRecord & { occurrence: OccurrenceRecord })[];
  nextHabit: (HabitRecord & { occurrence: OccurrenceRecord }) | undefined;
};

/**
 * Single source of truth for Today & HomeWidgetPreview counts so both always agree.
 * Counts only active habits that actually have a scheduled occurrence for `date`.
 * Sorts open habits by reminderTime ascending (untimed last).
 */
export function computeTodayMetrics(
  habits: readonly HabitRecord[],
  occurrences: readonly OccurrenceRecord[],
  date: string,
  restDay = false,
): TodayMetrics {
  const activeById = new Map(
    habits.filter(habit => habit.status === 'active').map(habit => [habit.id, habit]),
  );
  const scheduledPairs: (HabitRecord & { occurrence: OccurrenceRecord })[] = [];
  for (const occ of occurrences) {
    if (occ.scheduledFor.slice(0, 10) !== date) continue;
    const habit = activeById.get(occ.habitId);
    if (!habit) continue;
    scheduledPairs.push({ ...habit, occurrence: occ });
  }

  const actionable = scheduledPairs.filter(item => item.occurrence.status !== 'excused');
  const completedCount = scheduledPairs.filter(item => item.occurrence.status === 'completed').length;
  const scheduledCount = actionable.length > 0 || completedCount > 0
    ? actionable.length
    : scheduledPairs.length;
  const allDone = !restDay && actionable.length > 0 && completedCount === actionable.length;

  const openScheduled = scheduledPairs
    .filter(item => item.occurrence.status === 'expected' || item.occurrence.status === 'unknown')
    .sort((a, b) => {
      const aTime = typeof a.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(a.reminderTime) ? a.reminderTime : '99:99';
      const bTime = typeof b.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(b.reminderTime) ? b.reminderTime : '99:99';
      return aTime.localeCompare(bTime);
    });

  return {
    scheduledCount,
    completedCount,
    allDone,
    openScheduled,
    nextHabit: restDay ? undefined : openScheduled[0],
  };
}
