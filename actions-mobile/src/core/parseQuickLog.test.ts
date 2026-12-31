import { describe, expect, it } from 'vitest';
import { parseQuickLog, parseQuickLogMany } from './parseQuickLog';

describe('parseQuickLog', () => {
  it('recognizes activity without matching words inside unrelated text', () => {
    expect(parseQuickLog('ran 3k')).toMatchObject({ kind: 'run', value: 3, unit: 'km' });
    expect(parseQuickLog('grand plans')).toMatchObject({ kind: 'note' });
  });

  it('converts the provided units and keeps the original text', () => {
    expect(parseQuickLog('drank 2 l')).toMatchObject({ kind: 'water', value: 2000, unit: 'ml', raw: 'drank 2 l' });
    expect(parseQuickLog('drank 2 glasses of water')).toMatchObject({ kind: 'water', value: 500, unit: 'ml' });
    expect(parseQuickLog('workout 2 hrs')).toMatchObject({ kind: 'workout', value: 120, unit: 'min' });
    expect(parseQuickLog('walked 500 m')).toMatchObject({ kind: 'walk', value: 0.5, unit: 'km' });
    expect(parseQuickLog('walked 30 mins')).toMatchObject({ kind: 'walk', value: 30, unit: 'min' });
    expect(parseQuickLog('ran 20 mins')).toMatchObject({ kind: 'run', value: 20, unit: 'min' });
  });

  it('treats empty and unrecognized text as notes', () => {
    expect(parseQuickLog('')).toMatchObject({ kind: 'note', value: null });
    expect(parseQuickLog('a quiet day')).toMatchObject({ kind: 'note', raw: 'a quiet day' });
  });

  it('does not steal numbers across multi-entity inputs or accept negative values', () => {
    const multi = parseQuickLog('drank 2L water and slept 7h ran -5k');
    expect(multi).toMatchObject({ kind: 'note', value: null, ambiguous: true });

    expect(parseQuickLog('ran -5k')).toMatchObject({ kind: 'run', value: null, unit: 'km' });
    expect(parseQuickLog('drank 2l')).toMatchObject({ kind: 'water', value: 2000, unit: 'ml' });
  });

  it('splits multi-action voice sentences cleanly', () => {
    const items = parseQuickLogMany('walked 30 mins and drank 2 glasses water, slept 7h');
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ kind: 'walk', value: 30, unit: 'min' });
    expect(items[1]).toMatchObject({ kind: 'water', value: 500, unit: 'ml' });
    expect(items[2]).toMatchObject({ kind: 'sleep', value: 7, unit: 'h' });
  });

  it('leaves the unit unset for a bare run or walk number', () => {
    expect(parseQuickLog('ran 20')).toMatchObject({ kind: 'run', value: 20, unit: null, needsUnit: true });
    expect(parseQuickLogMany('walked 20 and drank 500 ml water')[0]).toMatchObject({ kind: 'walk', unit: null, needsUnit: true });
  });
});
