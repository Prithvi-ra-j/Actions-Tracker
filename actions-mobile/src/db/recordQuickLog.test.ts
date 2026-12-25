import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordQuickLog } from './recordQuickLog';

const database = vi.hoisted(() => ({ transaction: { runAsync: vi.fn() }, withExclusiveTransactionAsync: vi.fn() }));
vi.mock('./sqlite', () => ({ getDatabase: vi.fn().mockResolvedValue(database), markSnapshotDirty: vi.fn() }));
vi.mock('./launchRepositories', () => ({ occurrencesRepository: {} }));

describe('recordQuickLog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.withExclusiveTransactionAsync.mockImplementation(async callback => callback(database.transaction));
    database.transaction.runAsync.mockResolvedValue({});
  });

  it('records a workout, its log, and its fact together with linked IDs', async () => {
    await recordQuickLog({ kind: 'workout', text: 'Lift', value: 30, unit: 'min', axis: 'body' });
    expect(database.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    const [logCall, sessionCall, factCall] = database.transaction.runAsync.mock.calls;
    const log = JSON.parse(logCall![5]);
    const session = JSON.parse(sessionCall![4]);
    const fact = JSON.parse(factCall![5]);
    expect(log).toMatchObject({ type: 'gym_session', axis: 'body', sessionId: session.id, meta: { factId: fact.id } });
    expect(session).toMatchObject({ minutes: 30, supportingFactIds: [fact.id] });
    expect(fact).toMatchObject({ type: 'body.training.session', meta: { domain: 'body' } });
  });

  it('rejects empty or invalid entries before writing', async () => {
    await expect(recordQuickLog({ kind: 'note', text: ' ', value: null, unit: null, axis: 'body' })).rejects.toThrow('Invalid entry');
    expect(database.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  });

  it('keeps a replayed intent from creating more workout evidence', async () => {
    database.transaction.runAsync.mockResolvedValueOnce({ changes: 0 });
    await recordQuickLog({ kind: 'walk', text: 'Walk', value: 20, unit: 'min', axis: 'body' }, 'quick_test');
    expect(database.transaction.runAsync).toHaveBeenCalledTimes(1);
  });
});
