export type DocumentRecord = {
  id: string;
  [key: string]: unknown;
};

export interface Repository<T extends DocumentRecord> {
  getAll(): Promise<T[]>;
  getById(id: string): Promise<T | null>;
  create(record: T): Promise<T>;
  update(record: T): Promise<T>;
  delete(id: string): Promise<void>;
}

export class MemoryRepository<T extends DocumentRecord> implements Repository<T> {
  private readonly records = new Map<string, T>();

  async getAll(): Promise<T[]> {
    return [...this.records.values()];
  }

  async getById(id: string): Promise<T | null> {
    return this.records.get(id) ?? null;
  }

  async create(record: T): Promise<T> {
    this.records.set(record.id, { ...record });
    return { ...record };
  }

  async update(record: T): Promise<T> {
    if (!this.records.has(record.id)) throw new Error(`Record ${record.id} does not exist`);
    this.records.set(record.id, { ...record });
    return { ...record };
  }

  async delete(id: string): Promise<void> {
    this.records.delete(id);
  }
}
