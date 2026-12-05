import { FACT_TYPES } from '../core/facts/factTypes.js';
import { buildFact } from '../models/factSchema.js';
import { parseLocalDate } from '../helpers/dateHelpers.js';
import { dbAdd, dbDelete, dbGet, dbGetAll, dbGetAllByIndex, dbPut, writeSequence } from './db.js';

const WEEKLY_PLAN_ID = 'weekly';
const WEEKDAYS = 7;
const MEALS = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);

function requireDate(date) {
  if (!parseLocalDate(date)) throw new Error('Choose a valid date.');
}

function nonNegativeNumber(value, label, { required = false } = {}) {
  if (value === '' || value === null || value === undefined) {
    if (required) throw new Error(`${label} is required.`);
    return 0;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  return parsed;
}

function makeDefaultPlan() {
  return {
    id: WEEKLY_PLAN_ID,
    days: Array.from({ length: WEEKDAYS }, (_, weekday) => ({
      weekday,
      focus: '',
      exercises: [],
    })),
  };
}

export async function addFoodEntry(entry) {
  const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
  if (!name) throw new Error('Enter a food name.');
  requireDate(entry.date);
  if (!MEALS.has(entry.meal)) throw new Error('Choose a meal.');

  const record = {
    id: crypto.randomUUID(),
    name,
    date: entry.date,
    meal: entry.meal,
    serving: typeof entry.serving === 'string' ? entry.serving.trim() : '',
    calories: nonNegativeNumber(entry.calories, 'Calories', { required: true }),
    protein: nonNegativeNumber(entry.protein, 'Protein', { required: true }),
    carbs: nonNegativeNumber(entry.carbs, 'Carbohydrates', { required: true }),
    fat: nonNegativeNumber(entry.fat, 'Fat', { required: true }),
    fiber: nonNegativeNumber(entry.fiber, 'Fiber'),
    sodium: nonNegativeNumber(entry.sodium, 'Sodium'),
    createdAt: new Date().toISOString(),
  };
  await dbAdd('foodEntries', record);
  return record;
}

export async function getFoodEntriesForDate(date) {
  requireDate(date);
  const entries = await dbGetAllByIndex('foodEntries', 'date', date);
  return entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getRecentFoodEntries(limit = 8) {
  const entries = await dbGetAll('foodEntries');
  const seen = new Set();
  return entries
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter(entry => {
      const key = `${entry.name.toLowerCase()}|${entry.serving.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

export async function deleteFoodEntry(id) {
  if (typeof id !== 'string' || !id) throw new Error('A food entry ID is required.');
  await dbDelete('foodEntries', id);
}

export async function getWeeklyWorkoutPlan() {
  return await dbGet('workoutPlans', WEEKLY_PLAN_ID) ?? makeDefaultPlan();
}

export async function saveWeeklyWorkoutPlan(plan) {
  if (!Array.isArray(plan?.days) || plan.days.length !== WEEKDAYS) {
    throw new Error('A weekly plan must include all seven days.');
  }
  const days = plan.days.map((day, weekday) => {
    if (day.weekday !== weekday) throw new Error('Workout days are out of order.');
    if (typeof day.focus !== 'string') throw new Error('Workout focus must be text.');
    if (!Array.isArray(day.exercises) || day.exercises.some(exercise => typeof exercise !== 'string')) {
      throw new Error('Exercises must be entered as text.');
    }
    const focus = day.focus.trim();
    const exercises = day.exercises.map(exercise => exercise.trim()).filter(Boolean);
    if (focus.length > 100 || exercises.some(exercise => exercise.length > 100)) {
      throw new Error('Workout focus and exercise names must be 100 characters or fewer.');
    }
    if (exercises.length > 30) throw new Error('A day can include up to 30 exercises.');
    return {
      weekday,
      focus,
      exercises,
    };
  });
  const record = { id: WEEKLY_PLAN_ID, days, updatedAt: new Date().toISOString() };
  await dbPut('workoutPlans', record);
  return record;
}

export async function getWorkoutSessionsForDate(date) {
  requireDate(date);
  const sessions = await dbGetAllByIndex('gymSessions', 'date', date);
  return sessions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveWorkoutSession(session) {
  requireDate(session?.date);
  if (!Array.isArray(session.exercises) || session.exercises.length === 0) {
    throw new Error('Add at least one exercise.');
  }
  const exercises = session.exercises.map((exercise, index) => {
    const name = typeof exercise.name === 'string' ? exercise.name.trim() : '';
    if (!name) throw new Error(`Exercise ${index + 1} needs a name.`);
    const sets = nonNegativeNumber(exercise.sets, `Exercise ${index + 1} sets`, { required: true });
    const reps = nonNegativeNumber(exercise.reps, `Exercise ${index + 1} reps`, { required: true });
    if (!Number.isInteger(sets) || !Number.isInteger(reps)) {
      throw new Error(`Exercise ${index + 1} sets and reps must be whole numbers.`);
    }
    return {
      name: name.slice(0, 100),
      sets,
      reps,
      weight: nonNegativeNumber(exercise.weight, `Exercise ${index + 1} weight`),
    };
  });
  if (exercises.some(exercise => exercise.sets < 1 || exercise.reps < 1)) {
    throw new Error('Sets and reps must be at least 1.');
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const record = {
    id,
    date: session.date,
    title: typeof session.title === 'string' ? session.title.trim().slice(0, 100) : '',
    exercises,
    durationMinutes: nonNegativeNumber(session.durationMinutes, 'Duration'),
    notes: typeof session.notes === 'string' ? session.notes.trim().slice(0, 1000) : '',
    isBenchmarkAttempt: session.isBenchmarkAttempt === true,
    createdAt,
  };
  const log = {
    id: crypto.randomUUID(),
    axis: 'body',
    type: 'gym_session',
    value: 1,
    date: session.date,
    meta: {
      sessionId: id,
      exercises,
      notes: record.notes,
      isBenchmarkAttempt: record.isBenchmarkAttempt,
    },
    createdAt,
  };
  const fact = buildFact(`fact_${crypto.randomUUID()}`, {
    type: FACT_TYPES.BODY_WORKOUT,
    value: 1,
    meta: {
      domain: 'body',
      sessionId: id,
      sessionType: record.title || 'workout',
      durationMinutes: record.durationMinutes,
      exerciseCount: exercises.length,
      exercises,
    },
    source: { type: 'manual' },
    occurredAt: new Date(`${session.date}T12:00:00`).toISOString(),
  });

  await writeSequence(['gymSessions', 'logs', 'facts'], transaction => {
    transaction.objectStore('gymSessions').add(record);
    transaction.objectStore('logs').add(log);
    transaction.objectStore('facts').add(fact);
  });
  return record;
}
