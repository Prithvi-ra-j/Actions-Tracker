import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordLearningPractice, undoLearningPractice } from './learningPractice';

const database = vi.hoisted(() => ({
  transaction: { getFirstAsync: vi.fn(), runAsync: vi.fn() },
  withExclusiveTransactionAsync: vi.fn(),
}));

vi.mock('./sqlite', () => ({ getDatabase: vi.fn().mockResolvedValue(database) }));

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

  it('undoes a recorded practice entry atomically without going below zero', async () => {
    database.transaction.getFirstAsync.mockResolvedValue({ data: JSON.stringify({ id: 'topic', title: 'Topic', practiceCount: 0 }) });
    await undoLearningPractice('topic', 'log_1');
    const update = database.transaction.runAsync.mock.calls[0]!;
    expect(JSON.parse(update[1])).toMatchObject({ id: 'topic', practiceCount: 0 });
    const remove = database.transaction.runAsync.mock.calls[1]!;
    expect(remove[0]).toBe('DELETE FROM logs WHERE id = ?');
    expect(remove[1]).toBe('log_1');
  });

  it('does not insert evidence for a missing topic', async () => {
    database.transaction.getFirstAsync.mockResolvedValue(null);
    await expect(recordLearningPractice('missing')).rejects.toThrow('Learning topic not found');
    expect(database.transaction.runAsync).not.toHaveBeenCalled();
  });
});