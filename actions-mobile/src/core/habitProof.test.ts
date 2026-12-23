import { describe, expect, it } from 'vitest';
import { detectHabitProofSpec, formatCardioPace, formatHabitProofSummary } from './habitProof';

describe('habitProof', () => {
  it('detects reading habits and extracts page target', () => {
    const spec = detectHabitProofSpec('Read 10 pages', 'Before bed');
    expect(spec.kind).toBe('book_reading');
    expect(spec.targetValue).toBe(10);
    expect(spec.unit).toBe('pages');
    expect(spec.askBook).toBe(true);
  });

  it('detects reading habits in minutes', () => {
    const spec = detectHabitProofSpec('Read 20 min');
    expect(spec.kind).toBe('book_reading');
    expect(spec.targetValue).toBe(20);
    expect(spec.unit).toBe('min');
    expect(spec.askBook).toBe(true);
  });

  it('detects sleep habits with honest steps around target', () => {
    const spec = detectHabitProofSpec('Sleep 8 hours');
    expect(spec.kind).toBe('sleep');
    expect(spec.targetValue).toBe(8);
    expect(spec.unit).toBe('h');
    expect(spec.quickSteps).toContain(7);
    expect(spec.quickSteps).toContain(8);
  });

  it('detects cardio distance habits and asks duration', () => {
    const spec = detectHabitProofSpec('Run 5 km');
    expect(spec.kind).toBe('distance');
    expect(spec.targetValue).toBe(5);
    expect(spec.unit).toBe('km');
    expect(spec.askDuration).toBe(true);
  });

  it('detects hydration, duration, quantity, and simple habits', () => {
    expect(detectHabitProofSpec('Drink 2.5L water')).toMatchObject({ kind: 'hydration', targetValue: 2.5, unit: 'L' });
    expect(detectHabitProofSpec('Meditate 15 min')).toMatchObject({ kind: 'duration', targetValue: 15, unit: 'min' });
    expect(detectHabitProofSpec('30 push-ups')).toMatchObject({ kind: 'quantity', targetValue: 30, unit: 'push-ups' });
    expect(detectHabitProofSpec('Make bed')).toMatchObject({ kind: 'simple', targetValue: null });
  });

  it('formats proof summaries honestly including partial sleep and book page progress', () => {
    expect(formatHabitProofSummary({
      kind: 'book_reading',
      bookTitle: 'Atomic Habits',
      value: 12,
      unit: 'pages',
      currentPage: 122,
      loggedAt: '2026-12-24T00:00:00.000Z',
    })).toBe('Atomic Habits · +12 p · p. 122');

    expect(formatHabitProofSummary({
      kind: 'sleep',
      value: 7,
      targetValue: 8,
      unit: 'h',
      loggedAt: '2026-12-24T00:00:00.000Z',
    })).toBe('7 h / 8 h');

    expect(formatHabitProofSummary({
      kind: 'distance',
      value: 4.5,
      unit: 'km',
      durationMinutes: 28,
      loggedAt: '2026-12-24T00:00:00.000Z',
    })).toBe('4.5 km · 28 min');
  });

  it('formats cardio pace cleanly', () => {
    expect(formatCardioPace(5, 30, 'km')).toBe('6:00 /km');
    expect(formatCardioPace(0, 30, 'km')).toBeNull();
  });
});
