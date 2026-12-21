import { describe, expect, it } from 'vitest';
import { computeExerciseVolume, computeSessionVolume, formatCompactExerciseSummary } from './bodyVolume';

describe('bodyVolume', () => {
  it('computes uniform strength set volume accurately (3×10 @ 10 kg = 300 kg)', () => {
    const ex = {
      name: 'Barbell squat',
      kind: 'strength' as const,
      sets: 3,
      reps: 10,
      weight: 10,
      setRows: [
        { reps: 10, weight: 10 },
        { reps: 10, weight: 10 },
        { reps: 10, weight: 10 },
      ],
    };
    expect(computeExerciseVolume(ex)).toBe(300);
    expect(formatCompactExerciseSummary(ex)).toBe('3×10 · 10 kg');
  });

  it('reports honest summary when only one set has weight (100 kg, not 3×10 · 10 kg)', () => {
    const ex = {
      name: 'Barbell squat',
      kind: 'strength' as const,
      sets: 3,
      reps: 10,
      weight: 10,
      setRows: [
        { reps: 10, weight: 10 },
        { reps: 10, weight: 0 },
        { reps: 10, weight: 0 },
      ],
    };
    expect(computeExerciseVolume(ex)).toBe(100);
    expect(formatCompactExerciseSummary(ex)).toBe('3 sets · 0–10 kg');
  });

  it('falls back to sets × reps × weight when setRows is empty', () => {
    const ex = { name: 'Bench press', kind: 'strength' as const, sets: 4, reps: 5, weight: 60 };
    expect(computeSessionVolume([ex])).toBe(1200);
  });

  it('returns zero volume for bodyweight and cardio movements', () => {
    expect(computeSessionVolume([
      { name: 'Plank', kind: 'bodyweight', sets: 3, reps: 0, weight: 0, holdSeconds: 45 },
      { name: 'Running', kind: 'cardio', sets: 0, reps: 0, weight: 0, durationMinutes: 30, distanceKm: 5 },
    ])).toBe(0);
    expect(formatCompactExerciseSummary({ name: 'Plank', kind: 'bodyweight', sets: 3, reps: 0, weight: 0, holdSeconds: 45 })).toBe('3×45s hold');
    expect(formatCompactExerciseSummary({ name: 'Running', kind: 'cardio', sets: 0, reps: 0, weight: 0, durationMinutes: 30, distanceKm: 5 })).toBe('30 min · 5 km');
  });
});
