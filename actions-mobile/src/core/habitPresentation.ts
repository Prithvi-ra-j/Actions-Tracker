import type { HabitRecord, OccurrenceRecord } from '../db/launchRepositories';
import { COPY } from '../copy';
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

export function checkInStatusLabel(occurrence?: OccurrenceRecord | null) {
  switch (occurrence?.status) {
    case 'completed':
      return occurrence.completionVersion === 'tiny' ? 'Tiny version logged' : 'Completed';
    case 'excused':
      if (occurrence.reason === 'parked') {
        const destination = occurrence.rescheduledTo;
        return destination && parseLocalDate(destination) ? `Moved to ${friendlyDate(destination)}` : 'Moved';
      }
      if (occurrence.reason === 'rest_day') return COPY.todayCopy.restDay;
      return occurrence.reason === 'action_inactive' ? 'Paused' : 'Excused';
    case 'missed':
      return occurrence.reason === 'skipped' ? 'Skipped' : 'Missed';
    case 'unknown':
      return 'Not logged';
    case 'expected':
      return 'Scheduled';
    default:
      return 'Not scheduled';
  }
}
