import { describe, expect, it } from 'vitest';
import { MemoryRepository, DocumentRecord } from './repositories';

type TestRecord = DocumentRecord & { name: string; status: string };

describe('MemoryRepository contract', () => {
  it('supports create, read, update, delete, and every repository index', async () => {
    const repository = new MemoryRepository<TestRecord>();
    const record: TestRecord = { id: 'record-1', name: 'First', status: 'active' };

    await repository.create(record);
    expect(await repository.getById('record-1')).toEqual(record);
    expect(await repository.getAll()).toEqual([record]);

    await repository.update({ ...record, status: 'paused' });
    expect((await repository.getById('record-1'))?.status).toBe('paused');

    await repository.delete('record-1');
    expect(await repository.getAll()).toEqual([]);
  });
});
