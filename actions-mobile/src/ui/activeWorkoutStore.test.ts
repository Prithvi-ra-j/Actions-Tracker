import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearActiveWorkoutSnapshot,
  getActiveWorkoutSnapshot,
  setActiveWorkoutSnapshot,
  startActiveWorkout,
} from './activeWorkoutStore';

const mockSettings = vi.hoisted(() => ({
  getById: vi.fn(),
  create: vi.fn().mockResolvedValue({}),
  delete: vi.fn().mockResolvedValue({}),
}));

vi.mock('../db/launchRepositories', () => ({
  settingsRepository: mockSettings,
}));

describe('activeWorkoutStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearActiveWorkoutSnapshot();
  });

  it('starts and retains an active workout snapshot across consumers', () => {
    const startedAt = startActiveWorkout({
      title: 'Push day',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [],
    }, '2026-12-24');

    const snapshot = getActiveWorkoutSnapshot();
    expect(snapshot.activeSince).toBe(startedAt);
    expect(snapshot.date).toBe('2026-12-24');
    expect(snapshot.workoutDraft?.title).toBe('Push day');
    expect(snapshot.restUntil).toBeNull();
  });

  it('preserves absolute restUntil timestamps and clears cleanly', () => {
    startActiveWorkout({
      title: 'Leg day',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [],
    }, '2026-12-24');
    const restEnds = Date.now() + 90_000;
    setActiveWorkoutSnapshot(prev => ({ ...prev, restUntil: restEnds }));
    expect(getActiveWorkoutSnapshot().restUntil).toBe(restEnds);

    clearActiveWorkoutSnapshot();
    expect(getActiveWorkoutSnapshot().workoutDraft).toBeNull();
    expect(getActiveWorkoutSnapshot().activeSince).toBeNull();
    expect(getActiveWorkoutSnapshot().restUntil).toBeNull();
  });
});
