import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { scheduledCompletion } from '../copy';
import { checkInStatusLabel } from '../core/habitPresentation';
import type { OccurrenceRecord } from '../db/launchRepositories';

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
      join(process.cwd(), 'src', 'copy.ts'),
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
      const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node: ts.Node) {
        if (
          (ts.isStringLiteral(node) || ts.isJsxText(node) || ts.isNoSubstitutionTemplateLiteral(node)
            || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))
          && !ts.isImportDeclaration(node.parent) && !ts.isExportDeclaration(node.parent)
        ) {
          const literal = node.text;
          const phrase = forbidden.find(banned => literal.toLowerCase().includes(banned));
          const hiddenLabel = /\b(?:Judgment|Discipline)\b/.exec(literal)?.[0];
          expect(phrase ?? hiddenLabel, `Disallowed copy in ${file}: ${literal}`).toBeUndefined();
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  });

  it('formats the same scheduled count for the widget and accessible labels', () => {
    expect(scheduledCompletion(0, 1, 'en-US')).toEqual({
      compact: '0 of 1 done',
      full: '0 of 1 scheduled action completed',
    });
    expect(scheduledCompletion(1234, 2500, 'en-US').full).toBe('1,234 of 2,500 scheduled actions completed');
  });

  it('keeps skipped, moved, paused and rest check-ins distinct', () => {
    const occurrence: OccurrenceRecord = { id: 'check-in', habitId: 'habit', scheduledFor: '2027-01-01', status: 'excused' };
    expect(checkInStatusLabel({ ...occurrence, reason: 'rest_day' })).toBe('Rest day');
    expect(checkInStatusLabel({ ...occurrence, reason: 'parked', rescheduledTo: '2027-01-02' })).toMatch(/^Moved to /);
    expect(checkInStatusLabel({ ...occurrence, reason: 'action_inactive' })).toBe('Paused');
    expect(checkInStatusLabel({ ...occurrence, status: 'missed', reason: 'skipped' })).toBe('Skipped');
    expect(checkInStatusLabel({ ...occurrence, status: 'unknown' })).toBe('Not logged');
    expect(checkInStatusLabel(undefined)).toBe('Not scheduled');
  });
});
