import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelHabitReminders, completeReminderHabit, isWithinQuietHours, parseReminderTime, scheduleHabitReminder } from './notifications';

const notifications = vi.hoisted(() => ({
  getAllScheduledNotificationsAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
  setNotificationHandler: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
}));
const repositories = vi.hoisted(() => ({
  habitsRepository: { getById: vi.fn() },
  occurrencesRepository: { getById: vi.fn(), update: vi.fn() },
  settingsRepository: { getById: vi.fn() },
}));

vi.mock('expo-notifications', () => ({ ...notifications, AndroidImportance: { DEFAULT: 3 }, SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly' } }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('../db/launchRepositories', () => repositories);
vi.mock('../core/dateHelpers', async importOriginal => ({
  ...await importOriginal<typeof import('../core/dateHelpers')>(),
  localDateStr: () => '2026-12-09',
}));

describe('habit reminders', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cancels habit reminders without touching other notifications', async () => {
    notifications.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'habit', content: { data: { habitName: 'Read' } } },
      { identifier: 'snooze', content: { data: { habitName: 'Walk' } } },
      { identifier: 'other', content: { data: { kind: 'backup' } } },
    ]);
    notifications.cancelScheduledNotificationAsync.mockResolvedValue(undefined);
    await cancelHabitReminders();
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('habit');
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('snooze');
    expect(notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('other');
  });

  it('completes the scheduled occurrence for the requested habit', async () => {
    repositories.habitsRepository.getById.mockResolvedValue({ id: 'walk', status: 'active', frequency: { type: 'daily' }, tinyVersion: 'Put on shoes' });
    repositories.settingsRepository.getById.mockResolvedValue(null);
    repositories.occurrencesRepository.getById.mockResolvedValue({ id: 'occ_walk_2026-12-09', habitId: 'walk', scheduledFor: '2026-12-09', status: 'expected' });
    await completeReminderHabit('walk', '2026-12-09');
    expect(repositories.occurrencesRepository.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'occ_walk_2026-12-09', status: 'completed', completionVersion: 'full' }));
    await completeReminderHabit('walk', '2026-12-09', 'tiny');
    expect(repositories.occurrencesRepository.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'occ_walk_2026-12-09', status: 'completed', completionVersion: 'tiny', completionVersionText: 'Put on shoes' }));
  });

  it('does not complete a dated rest-day habit', async () => {
    repositories.habitsRepository.getById.mockResolvedValue({ id: 'walk', status: 'active', frequency: { type: 'daily' } });
    repositories.settingsRepository.getById.mockImplementation(async (key: string) => key === 'restDay:2026-12-09' ? { value: true } : null);
    await completeReminderHabit('walk', '2026-12-09');
    expect(repositories.occurrencesRepository.update).not.toHaveBeenCalled();
  });

  it('does not complete a rest-day or unscheduled habit', async () => {
    repositories.habitsRepository.getById.mockResolvedValue({ id: 'walk', status: 'active', frequency: { type: 'daily' } });
    repositories.settingsRepository.getById.mockResolvedValue({ value: '2026-12-09' });
    await completeReminderHabit('walk', '2026-12-09');
    repositories.settingsRepository.getById.mockResolvedValue(null);
    repositories.habitsRepository.getById.mockResolvedValue({ id: 'walk', status: 'active', frequency: { type: 'weekly', days: [1] } });
    await completeReminderHabit('walk', '2026-12-09');
    expect(repositories.occurrencesRepository.update).not.toHaveBeenCalled();
  });

  it('does not apply an old reminder to today', async () => {
    repositories.habitsRepository.getById.mockResolvedValue({ id: 'walk', status: 'active', frequency: { type: 'daily' } });
    await completeReminderHabit('walk', '2026-12-08');
    expect(repositories.occurrencesRepository.update).not.toHaveBeenCalled();
  });

  it('schedules weekly reminders only on configured weekdays', async () => {
    notifications.scheduleNotificationAsync.mockResolvedValue('scheduled');
    await scheduleHabitReminder('Walk', 8, 0, 'walk', { type: 'weekly', days: [1, 3, 3] });
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(notifications.scheduleNotificationAsync.mock.calls[0]?.[0].content).toMatchObject({
      body: 'You have an action planned.', data: { habitId: 'walk' },
    });
    expect(notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(1, expect.objectContaining({ trigger: expect.objectContaining({ type: 'weekly', weekday: 2 }) }));
    expect(notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(2, expect.objectContaining({ trigger: expect.objectContaining({ type: 'weekly', weekday: 4 }) }));
  });

  it('parses local reminder times and respects quiet hours across midnight', () => {
    expect(parseReminderTime('18:35')).toEqual({ hour: 18, minute: 35 });
    expect(parseReminderTime('25:00')).toEqual({ hour: 8, minute: 0 });
    expect(isWithinQuietHours('23:30', { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours('06:59', { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours('07:00', { start: '22:00', end: '07:00' })).toBe(false);
    expect(isWithinQuietHours('12:00', { start: '22:00', end: '07:00' })).toBe(false);
  });
});
