import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|jsx)$/.test(name) ? [path] : [];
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
    const forbidden = ['Actions Tracker', 'Judgment', 'Discipline', 'Level up'];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const banned of forbidden) {
        expect(text, `${banned} found in ${file}`).not.toContain(banned);
      }
    }
  });
});
