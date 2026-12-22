import { describe, expect, it } from 'vitest';
import { calibrationCopy, evidenceMix, evidenceMovedThisWeek, momentumDescription, momentumLabel } from './progressPresentation';

describe('progress presentation helpers', () => {
  it('builds a proportional evidence mix without inventing evidence', () => {
    expect(evidenceMix({ completed: 3, notes: 1, milestones: 0 })).toEqual({
      total: 4,
      segments: [
        { key: 'completed', label: 'Habit completions', value: 3, share: 0.75 },
        { key: 'notes', label: 'Notes and practice', value: 1, share: 0.25 },
        { key: 'milestones', label: 'Milestones', value: 0, share: 0 },
      ],
    });
    expect(evidenceMix({ completed: 0, notes: 0, milestones: 0 }).total).toBe(0);
  });

  it('uses calm calibration language and avoids score framing', () => {
    expect(calibrationCopy('Calibrating', 2, 1)).toContain('3 more active days');
    expect(calibrationCopy('Provisional', 5, 2)).toContain('early read');
    expect(calibrationCopy('Calibrated', 5, 4)).toContain('baseline');
  });

  it('keeps only evidence dated within the trailing seven days', () => {
    expect(evidenceMovedThisWeek([
      { date: '2026-12-01', name: 'Old' },
      { date: '2026-12-06', name: 'Recent' },
      { date: '2026-12-13', name: 'Future' },
    ], '2026-12-12')).toEqual([{ date: '2026-12-06', name: 'Recent' }]);
  });

  it('returns distinct labels and descriptions for calibrated momentum states', () => {
    expect(momentumLabel('Building', 'Calibrated')).toBe('Rising pace');
    expect(momentumLabel('Steady', 'Calibrated')).toBe('On pace');
    expect(momentumLabel('Resting', 'Calibrated')).toBe('Quieter week');
    expect(momentumLabel('Building', 'Calibrated', true)).toBe('Paused');
    expect(momentumDescription('Building', 'Calibrated', 10, 4)).not.toBe(
      momentumDescription('Steady', 'Calibrated', 10, 4),
    );
  });
});
