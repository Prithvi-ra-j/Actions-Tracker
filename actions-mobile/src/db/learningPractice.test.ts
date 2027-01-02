import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordLearningPractice, undoLearningPractice } from './learningPractice';

const database = vi.hoisted(() => ({
  transaction: { getFirstAsync: vi.fn(), getAllAsync: vi.fn(), runAsync: vi.fn() },
  withExclusiveTransactionAsync: vi.fn(),
}));

vi.mock('./sqlite', () => ({ getDatabase: vi.fn().mockResolvedValue(database), markSnapshotDirty: vi.fn() }));

describe('recordLearningPractice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.withExclusiveTransactionAsync.mockImplementation(async callback => callback(database.transaction));
    database.transaction.runAsync.mockResolvedValue({});
  });

  it('updates the count and inserts dated knowledge evidence in one transaction', async () => {
    database.transaction.getFirstAsync.mockResolvedValue({ data: JSON.stringify({ id: 'topic', title: 'Topic', practiceCount: 2 }) });
    await recordLearningPractice('topic');
    expect(database.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    const update = database.transaction.runAsync.mock.calls[0]!;
    expect(JSON.parse(update[1])).toMatchObject({ id: 'topic', practiceCount: 3 });
    const insert = database.transaction.runAsync.mock.calls[1]!;
    expect(JSON.parse(insert[5])).toMatchObject({ axis: 'knowledge', type: 'learning_practice', learningId: 'topic', title: 'Practiced Topic', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  });

  it('updates the latest practice after a real deletion and leaves a repeated or mismatched undo alone', async () => {
    const previous = '2026-12-31T08:00:00.000Z';
    database.transaction.getFirstAsync.mockResolvedValue({ data: JSON.stringify({ id: 'topic', practiceCount: 2, lastPracticedAt: '2027-01-01T08:00:00.000Z' }) });
    database.transaction.getAllAsync.mockResolvedValue([{ id: 'earlier', date: '2026-12-31', practicedAt: previous }]);
    database.transaction.runAsync.mockResolvedValueOnce({ changes: 1 }).mockResolvedValueOnce({ changes: 1 }).mockResolvedValue({ changes: 0 });
    expect(await undoLearningPractice('topic', 'log_1')).toBe(true);
    expect(await undoLearningPractice('topic', 'log_1')).toBe(false);
    expect(await undoLearningPractice('other-topic', 'earlier')).toBe(false);
    const updates = database.transaction.runAsync.mock.calls.filter(([sql]) => sql.startsWith('UPDATE'));
    expect(updates).toHaveLength(1);
    expect(JSON.parse(updates[0]![1])).toMatchObject({ id: 'topic', practiceCount: 1, lastPracticedAt: previous });
  });

  it('does not insert evidence for a missing topic', async () => {
    database.transaction.getFirstAsync.mockResolvedValue(null);
    await expect(recordLearningPractice('missing')).rejects.toThrow('Learning topic not found');
    expect(database.transaction.runAsync).not.toHaveBeenCalled();
  });
});
