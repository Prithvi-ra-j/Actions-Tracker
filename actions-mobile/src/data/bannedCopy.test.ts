import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|jsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe('user-facing copy guard', () => {
  it('does not use the old product name or hidden attribute labels', () => {
    const files = [
      ...sourceFiles(join(process.cwd(), 'app')),
      ...sourceFiles(join(process.cwd(), 'src', 'data')),
      ...sourceFiles(join(process.cwd(), 'src', 'ui')),
      ...sourceFiles(join(process.cwd(), 'src', 'native')),
    ];
    const forbidden = [
      'actions tracker',
      'crush your goals',
      'unlock your potential',
      'supercharge',
      'level up',
      "you've got this",
    ];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      const lower = text.toLowerCase();
      for (const banned of forbidden) {
        expect(lower, `${banned} found in ${file}`).not.toContain(banned);
      }
      for (const exactBanned of ['Judgment', 'Discipline']) {
        expect(text, `${exactBanned} found in ${file}`).not.toContain(exactBanned);
      }
    }
  });
});
