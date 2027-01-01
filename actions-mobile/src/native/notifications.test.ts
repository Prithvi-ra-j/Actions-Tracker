import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelHabitReminders, completeReminderHabit, isWithinQuietHours, parseReminderTime, prepareHabitReminders, snoozeHabitReminder, syncHabitReminders } from './notifications';

const notifications = vi.hoisted(() => ({
  getAllScheduledNotificationsAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
  setNotificationHandler: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
  setNotificationCategoryAsync: vi.fn(),
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
}));
const completeReminderCheckIn = vi.hoisted(() => vi.fn());
const repositories = vi.hoisted(() => ({ habitsRepository: { getAll: vi.fn() }, settingsRepository: { getById: vi.fn() } }));
const calendar = vi.hoisted(() => ({
  readReminderCalendar: vi.fn(),
  readReminderDeliveryState: vi.fn(),
  saveReminderDeliveryState: vi.fn(),
}));

vi.mock('expo-notifications', () => ({ ...notifications, AndroidImportance: { DEFAULT: 3 }, SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly', DATE: 'date' } }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('../db/launchRepositories', () => repositories);
vi.mock('../db/reminderCalendar', () => ({ ...calendar, REMINDER_HORIZON_DAYS: 7 }));
vi.mock('../db/sqlite', () => ({ isUsingDemoDatabase: () => false }));
vi.mock('../db/habitProof', () => ({ completeReminderCheckIn }));
vi.mock('../core/dateHelpers', async importOriginal => {
  const actual = await importOriginal<typeof import('../core/dateHelpers')>();
  return { ...actual, localDateStr: (date?: Date) => date ? actual.localDateStr(date) : '2026-12-09' };
});

describe('habit reminders', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T07:30:00'));
    calendar.readReminderDeliveryState.mockImplementation(async () => ({ pending: [], unanswered: {} }));
    calendar.readReminderCalendar.mockResolvedValue({ rest: new Set(), closed: new Map(), dailyLimit: 3 });
    notifications.getAllScheduledNotificationsAsync.mockResolvedValue([]);
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  });
  afterEach(() => vi.useRealTimers());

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
    const deliveredAt = new Date('2026-12-09T08:00:00').getTime();
    await completeReminderHabit('walk', deliveredAt);
    await completeReminderHabit('walk', deliveredAt, 'tiny');
    expect(completeReminderCheckIn).toHaveBeenNthCalledWith(1, 'walk', '2026-12-09', 'full', deliveredAt);
    expect(completeReminderCheckIn).toHaveBeenNthCalledWith(2, 'walk', '2026-12-09', 'tiny', deliveredAt);
  });

  it('does not apply an old reminder to today', async () => {
    await completeReminderHabit('walk', new Date('2026-12-08T08:00:00').getTime());
    expect(completeReminderCheckIn).not.toHaveBeenCalled();
  });

  it('schedules weekly reminders only on configured weekdays', async () => {
    notifications.scheduleNotificationAsync.mockResolvedValue('scheduled');
    repositories.settingsRepository.getById.mockImplementation(async key => key === 'remindersEnabled' ? { value: true } : null);
    repositories.habitsRepository.getAll.mockResolvedValue([{ id: 'walk', status: 'active', frequency: { type: 'weekly', days: [1, 3, 3] } }]);
    await syncHabitReminders();
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(notifications.scheduleNotificationAsync.mock.calls[0]?.[0].content).toMatchObject({
      body: 'You have an action planned.', data: { habitId: 'walk' },
    });
    expect(notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(1, expect.objectContaining({ trigger: expect.objectContaining({ type: 'date', date: new Date('2026-12-09T08:00:00') }) }));
    expect(notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(2, expect.objectContaining({ trigger: expect.objectContaining({ type: 'date', date: new Date('2026-12-14T08:00:00') }) }));
  });

  it('parses local reminder times and respects quiet hours across midnight', () => {
    expect(parseReminderTime('18:35')).toEqual({ hour: 18, minute: 35 });
    expect(parseReminderTime('25:00')).toEqual({ hour: 8, minute: 0 });
    expect(isWithinQuietHours('23:30', { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours('06:59', { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours('07:00', { start: '22:00', end: '07:00' })).toBe(false);
    expect(isWithinQuietHours('12:00', { start: '22:00', end: '07:00' })).toBe(false);
  });

  it('caps each day, skips rest and completed actions, and respects quiet hours', async () => {
    repositories.settingsRepository.getById.mockImplementation(async key => key === 'remindersEnabled' ? { value: true } : null);
    repositories.habitsRepository.getAll.mockResolvedValue([
      ...['a', 'b', 'c', 'd'].map(id => ({ id, status: 'active', reminderTime: '09:00' })),
      { id: 'quiet', status: 'active', reminderTime: '23:00' },
    ]);
    calendar.readReminderCalendar.mockResolvedValue({
      rest: new Set(['2026-12-10']), closed: new Map([[JSON.stringify(['a', '2026-12-09']), 'completed']]), dailyLimit: 3,
    });
    await syncHabitReminders();
    const requests = notifications.scheduleNotificationAsync.mock.calls.map(([request]) => request);
    const firstDay = requests.filter(request => request.trigger.date.getDate() === 9);
    expect(firstDay.map(request => request.content.data.habitId)).toEqual(['b', 'c', 'd']);
    expect(requests.some(request => request.trigger.date.getDate() === 10 || request.content.data.habitId === 'quiet')).toBe(false);
  });

  it('does not request again after permanent denial and removes stale reminders', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    repositories.settingsRepository.getById.mockResolvedValue({ value: true });
    notifications.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'stale', content: { categoryIdentifier: 'habit_reminder', data: { habitId: 'read' } } },
    ]);
    expect(await prepareHabitReminders()).toBe(false);
    await syncHabitReminders();
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('stale');
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('reconciles concurrent refreshes and keeps a single eligible snooze', async () => {
    const scheduled = new Map<string, { identifier: string; content: { data: Record<string, unknown> } }>();
    notifications.getAllScheduledNotificationsAsync.mockImplementation(async () => [...scheduled.values()]);
    notifications.scheduleNotificationAsync.mockImplementation(async request => {
      scheduled.set(request.identifier, request);
      return request.identifier;
    });
    notifications.cancelScheduledNotificationAsync.mockImplementation(async id => { scheduled.delete(id); });
    repositories.settingsRepository.getById.mockImplementation(async key => ({ value: key === 'remindersEnabled' ? true : { start: '00:00', end: '00:00' } }));
    repositories.habitsRepository.getAll.mockResolvedValue([{ id: 'read', status: 'active', reminderTime: '08:00' }]);
    await Promise.all([syncHabitReminders(), syncHabitReminders(), snoozeHabitReminder('read'), snoozeHabitReminder('read'), syncHabitReminders()]);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(4);
    expect(notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(scheduled.size).toBe(4);
    repositories.habitsRepository.getAll.mockResolvedValue([{ id: 'read', status: 'paused' }]);
    await syncHabitReminders();
    expect(scheduled.size).toBe(0);
  });

  it('pauses a habit after three elapsed unanswered reminders', async () => {
    repositories.settingsRepository.getById.mockImplementation(async key => key === 'remindersEnabled' ? { value: true } : null);
    repositories.habitsRepository.getAll.mockResolvedValue([{ id: 'read', status: 'active', reminderTime: '08:00' }]);
    calendar.readReminderDeliveryState.mockResolvedValue({
      pending: [{ habitId: 'read', at: new Date('2026-12-08T08:00:00').getTime() }],
      unanswered: { read: 2 },
    });
    await syncHabitReminders();
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(calendar.saveReminderDeliveryState).toHaveBeenCalledWith({ pending: [], unanswered: { read: 3 } });
  });

  it('backs off automatic reconciliation after a failure and permits a manual retry', async () => {
    notifications.getAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('Transient native failure'));
    await expect(syncHabitReminders()).rejects.toThrow('Transient native failure');
    await syncHabitReminders({ background: true });
    expect(notifications.getAllScheduledNotificationsAsync).toHaveBeenCalledOnce();
    await syncHabitReminders();
    expect(notifications.getAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  });
});
