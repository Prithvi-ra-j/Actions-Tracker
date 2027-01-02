import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteEvidenceLog, listEvidenceLog, updateEvidenceLog } from './evidenceLog';

const state = vi.hoisted(() => ({
  log: { id: 'log-1', date: '2026-12-10', type: 'gym_session', title: 'Run', value: 'Run', sessionId: 'session-1', meta: { factId: 'fact-1' } } as Record<string, unknown> | null,
  session: { id: 'session-1', title: 'Run', supportingFactIds: ['fact-1'] } as Record<string, unknown> | null,
  fact: { id: 'fact-1', type: 'body.training.session', meta: { domain: 'body', sessionType: 'Run' } } as Record<string, unknown> | null,
  learning: { id: 'topic-1', practiceCount: 2 } as Record<string, unknown> | null,
  statements: [] as { sql: string; args: unknown[] }[],
  logsRepository: {
    getAll: vi.fn(),
    getById: vi.fn(),
    read: vi.fn(),
  },
  db: {
    withExclusiveTransactionAsync: vi.fn(),
  },
}));

vi.mock('./launchRepositories', () => ({ logsRepository: state.logsRepository }));
vi.mock('./sqlite', () => ({ getDatabase: async () => state.db, markSnapshotDirty: vi.fn() }));

describe('evidence log actions', () => {
  beforeEach(() => {
    state.log = { id: 'log-1', date: '2026-12-10', type: 'gym_session', title: 'Run', value: 'Run', sessionId: 'session-1', meta: { factId: 'fact-1' } };
    state.session = { id: 'session-1', title: 'Run', supportingFactIds: ['fact-1'] };
    state.fact = { id: 'fact-1', type: 'body.training.session', meta: { domain: 'body', sessionType: 'Run' } };
    state.learning = { id: 'topic-1', practiceCount: 2 };
    state.statements = [];
    state.logsRepository.getAll.mockReset().mockResolvedValue([state.log, { id: 'meal', type: 'meal' }]);
    state.logsRepository.getById.mockReset().mockImplementation(async () => state.log);
    state.logsRepository.read.mockReset().mockImplementation(async () => state.log);
    state.db.withExclusiveTransactionAsync.mockReset().mockImplementation(async (callback: (transaction: unknown) => Promise<void>) => {
      const transaction = {
        runAsync: vi.fn(async (sql: string, ...args: unknown[]) => { state.statements.push({ sql, args }); return { changes: 1 }; }),
        getAllAsync: vi.fn(async () => []),
        getFirstAsync: vi.fn(async (sql: string) => {
          if (sql.includes('gymSessions')) return state.session ? { data: JSON.stringify(state.session) } : null;
          if (sql.includes('facts')) return state.fact ? { data: JSON.stringify(state.fact) } : null;
          if (sql.includes('learnings')) return state.learning ? { data: JSON.stringify(state.learning) } : null;
          return null;
        }),
      };
      await callback(transaction);
    });
  });

  it('only lists evidence-backed log types and edits titles with their linked source', async () => {
    expect(await listEvidenceLog()).toEqual([state.log]);
    const updated = await updateEvidenceLog('log-1', 'Morning walk');
    expect(updated).toMatchObject({ title: 'Morning walk', value: 'Morning walk' });
    expect(state.statements.map(statement => statement.sql)).toEqual([
      'UPDATE logs SET data = ? WHERE id = ?',
      'UPDATE gymSessions SET data = ? WHERE id = ?',
      'UPDATE facts SET data = ? WHERE id = ?',
    ]);
    expect(JSON.parse(String(state.statements[2]?.args[0])).meta.sessionType).toBe('Morning walk');
  });

  it('deletes only the selected entry and its directly-linked workout evidence', async () => {
    await deleteEvidenceLog('log-1');
    expect(state.statements.map(statement => statement.sql)).toEqual([
      'DELETE FROM logs WHERE id = ?',
      'DELETE FROM gymSessions WHERE id = ?',
      "DELETE FROM relations WHERE targetId = ? AND type = 'goal_workout'",
      'DELETE FROM facts WHERE id = ?',
    ]);
  });

  it('updates the practice count when a learning record is removed', async () => {
    state.log = { id: 'practice', type: 'learning_practice', learningId: 'topic-1' };
    await deleteEvidenceLog('practice');
    const updatedLearning = state.statements.find(statement => statement.sql.includes('UPDATE learnings'));
    expect(JSON.parse(String(updatedLearning?.args[0]))).toMatchObject({ practiceCount: 1 });
  });

  it('rejects empty or excessively long titles before writing', async () => {
    await expect(updateEvidenceLog('log-1', '  ')).rejects.toThrow('between 1 and 160');
    await expect(updateEvidenceLog('log-1', 'x'.repeat(161))).rejects.toThrow('between 1 and 160');
    expect(state.db.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  });
});
