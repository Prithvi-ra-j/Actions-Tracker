// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectSignals } from '../../src/domains/body/bodyEngine.js';
import { FACT_TYPES } from '../../src/core/facts/factTypes.js';
import { closeDB, exportDatabase, importDatabase, initDB } from '../../src/database/db.js';
import {
  addFoodEntry,
  deleteFoodEntry,
  getFoodEntriesForDate,
  getRecentFoodEntries,
  getWeeklyWorkoutPlan,
  getWorkoutSessionsForDate,
  saveWeeklyWorkoutPlan,
  saveWorkoutSession,
} from '../../src/database/bodyTrackingRepository.js';
import { getAllLogs } from '../../src/database/logsRepository.js';
import { getFactsByType } from '../../src/database/factsRepository.js';
import { addGymSession } from '../../src/database/gymSessionsRepository.js';

const DATABASE_NAME = 'actions-tracker';

function deleteDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion was blocked.'));
  });
}

describe('body tracking repository', () => {
  beforeEach(async () => {
    closeDB();
    await deleteDatabase();
    await initDB();
  });

  afterEach(async () => {
    closeDB();
    await deleteDatabase();
  });

  it('stores food entries by local date, supports recent repeats and deletion', async () => {
    const entry = await addFoodEntry({
      date: '2025-03-08',
      name: 'Oats',
      meal: 'Breakfast',
      serving: '1 cup',
      calories: '300',
      protein: '20',
      carbs: '45',
      fat: '8',
      fiber: '6',
      sodium: '',
    });

    expect(await getFoodEntriesForDate('2025-03-08')).toEqual([entry]);
    expect(await getFoodEntriesForDate('2025-03-09')).toEqual([]);
    expect(await getRecentFoodEntries()).toEqual([entry]);

    await expect(addFoodEntry({
      date: '2025-03-08', name: 'Bad entry', meal: 'Lunch',
      calories: '-1', protein: '0', carbs: '0', fat: '0',
    })).rejects.toThrow('Calories must be a non-negative number.');

    await deleteFoodEntry(entry.id);
    expect(await getFoodEntriesForDate('2025-03-08')).toEqual([]);
  });

  it('defaults to an editable seven-day plan and persists normalized exercises', async () => {
    const defaultPlan = await getWeeklyWorkoutPlan();
    expect(defaultPlan.days).toHaveLength(7);
    expect(defaultPlan.days[1]).toEqual({ weekday: 1, focus: '', exercises: [] });

    defaultPlan.days[1] = {
      weekday: 1,
      focus: 'Upper body',
      exercises: ['  Row  ', '', 'Press'],
    };
    const savedPlan = await saveWeeklyWorkoutPlan(defaultPlan);

    expect(savedPlan.days[1]).toEqual({
      weekday: 1,
      focus: 'Upper body',
      exercises: ['Row', 'Press'],
    });
    expect(await getWeeklyWorkoutPlan()).toEqual(savedPlan);
  });

  it('exports and restores locally entered food and workout plan data', async () => {
    const food = await addFoodEntry({
      date: '2025-03-08',
      name: 'Yogurt',
      meal: 'Snack',
      calories: '120',
      protein: '12',
      carbs: '10',
      fat: '3',
    });
    const plan = await getWeeklyWorkoutPlan();
    plan.days[2] = { weekday: 2, focus: 'Run', exercises: ['Easy run'] };
    const savedPlan = await saveWeeklyWorkoutPlan(plan);
    const backup = await exportDatabase();

    await importDatabase(backup);

    expect(await getFoodEntriesForDate('2025-03-08')).toEqual([food]);
    expect(await getWeeklyWorkoutPlan()).toEqual(savedPlan);
  });

  it('atomically records workouts in history, logs and the Body scoring ledger', async () => {
    const session = await saveWorkoutSession({
      date: '2025-03-08',
      title: 'Strength',
      durationMinutes: '45',
      notes: 'Felt good',
      exercises: [{ name: 'Row', sets: '3', reps: '8', weight: '25' }],
    });

    expect(await getWorkoutSessionsForDate('2025-03-08')).toEqual([session]);
    expect(await getAllLogs()).toEqual([expect.objectContaining({
      axis: 'body',
      type: 'gym_session',
      date: '2025-03-08',
      meta: expect.objectContaining({ sessionId: session.id }),
    })]);

    const workoutFacts = await getFactsByType(FACT_TYPES.BODY_WORKOUT);
    expect(workoutFacts).toHaveLength(1);
    expect(workoutFacts[0].meta).toMatchObject({ domain: 'body', sessionId: session.id });
    expect(collectSignals({ facts: workoutFacts })).toEqual([
      expect.objectContaining({
        signal: 'body.training',
        breakdown: { sessions: 1, days: 1 },
        supportingIds: [workoutFacts[0].id],
      }),
    ]);

    await expect(saveWorkoutSession({
      date: '2025-03-08',
      exercises: [{ name: 'Row', sets: '0', reps: '8' }],
    })).rejects.toThrow('Sets and reps must be at least 1.');
    expect(await getWorkoutSessionsForDate('2025-03-08')).toHaveLength(1);
  });

  it('keeps the existing gym-session repository on the same scoring path', async () => {
    const id = await addGymSession({
      date: '2025-03-08',
      exercises: [{ name: 'Walk', sets: '1', reps: '1' }],
    });

    expect(await getWorkoutSessionsForDate('2025-03-08')).toEqual([
      expect.objectContaining({ id, date: '2025-03-08' }),
    ]);
    expect(await getFactsByType(FACT_TYPES.BODY_WORKOUT)).toHaveLength(1);
  });
});
