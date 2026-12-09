import { describe, expect, it } from 'vitest';
import { parseQuickLog } from './parseQuickLog';

describe('parseQuickLog', () => {
  it('recognizes activity without matching words inside unrelated text', () => {
    expect(parseQuickLog('ran 3k')).toMatchObject({ kind: 'run', value: 3, unit: 'km' });
    expect(parseQuickLog('grand plans')).toMatchObject({ kind: 'note' });
  });

  it('converts the provided units and keeps the original text', () => {
    expect(parseQuickLog('drank 2 l')).toMatchObject({ kind: 'water', value: 2000, unit: 'ml', raw: 'drank 2 l' });
    expect(parseQuickLog('workout 2 hrs')).toMatchObject({ kind: 'workout', value: 120, unit: 'min' });
    expect(parseQuickLog('walked 500 m')).toMatchObject({ kind: 'walk', value: 0.5, unit: 'km' });
  });

  it('treats empty and unrecognized text as notes', () => {
    expect(parseQuickLog('')).toMatchObject({ kind: 'note', value: null });
    expect(parseQuickLog('a quiet day')).toMatchObject({ kind: 'note', raw: 'a quiet day' });
  });
});