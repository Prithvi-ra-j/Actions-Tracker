import type { HabitRecord } from '../db/launchRepositories';
import { parseLocalDate } from './dateHelpers';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function friendlyDate(date: string) {
  const parsed = parseLocalDate(date);
  if (!parsed) return date;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
    ...(parsed.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function scheduleLabel(habit: HabitRecord) {
  if (habit.oneOffDate) return 'Once · ' + friendlyDate(habit.oneOffDate);
  if (!habit.frequency || habit.frequency.type === 'daily') return 'Every day';
  const days = [...new Set(habit.frequency.days)].sort().map(day => DAY_NAMES[day] ?? '');
  return days.filter(Boolean).join(' · ') || 'Custom schedule';
}
