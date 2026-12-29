import type { BasePayload } from 'payload';

/*
Payload and Redis as far as the concept pages use them, in memory. Payload itself cannot be loaded
in Jest. The unique indexes are checked, as the numbers of questions and comments rely on them.
*/

type Row = Record<string, unknown> & { id: string };
interface Stored {
  row: Row;
  /** the newest draft, where it differs from what is live */
  draft?: Row | undefined;
}
interface Arguments {
  collection: string;
  id?: string;
  where?: Where;
  data?: Record<string, unknown>;
  draft?: boolean;
  sort?: string;
  limit?: number;
  req?: { context: Record<string, unknown> };
}
interface Where {
  and?: Where[];
  or?: Where[];
  [field: string]: unknown;
}

/** What Payload throws for the duplicate key of a unique index. */
export class DuplicateKeyError extends Error {}

const UNIQUE: Record<string, string[]> = { 'concept-items': ['uid', 'numberUid'] };

const matches = (row: Row, where: Where = {}): boolean =>
  Object.entries(where).every(([field, condition]) => {
    if (field === 'and') return (condition as Where[]).every((part) => matches(row, part));
    if (field === 'or') return (condition as Where[]).some((part) => matches(row, part));
    const {
      equals,
      in: list,
      greater_than: than,
      contains,
      exists,
    } = condition as {
      equals?: unknown;
      in?: unknown[];
      greater_than?: string;
      contains?: string;
      exists?: boolean;
    };
    if (contains !== undefined) return JSON.stringify(row[field] ?? '').includes(contains);
    if (exists !== undefined) return (typeof row[field] === 'string') === exists;
    if (than !== undefined) return String(row[field]) > than;
    return list === undefined ? row[field] === equals : list.includes(row[field]);
  });

/** Writes as MongoDB does: a value takes the place of the old one, `$push` adds one to a list. */
const write = (row: Row, data: Record<string, unknown>): void => {
  for (const [field, value] of Object.entries(structuredClone(data))) {
    const added = (value as { $push?: unknown } | null | undefined)?.$push;
    row[field] =
      added === undefined ? value : [...((row[field] as unknown[] | undefined) ?? []), added];
  }
};

/** A request to the database takes a moment, which lets two callers get in each other's way. */
const moment = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

export interface InMemoryPayload {
  payload: BasePayload;
  add: (collection: string, row: Record<string, unknown>) => Row;
  rows: (collection: string) => Row[];
  clear: () => void;
}

export const createInMemoryPayload = (): InMemoryPayload => {
  const collections = new Map<string, Stored[]>();
  let lastId = 0;
  let lastTime = 0;
  const all = (collection: string): Stored[] => {
    const stored = collections.get(collection) ?? [];
    collections.set(collection, stored);
    return stored;
  };
  const insert = (collection: string, data: Record<string, unknown>): Row => {
    const isTaken = (UNIQUE[collection] ?? []).some((field) =>
      all(collection).some(({ row }) => row[field] === data[field]),
    );
    if (isTaken) throw new DuplicateKeyError();
    lastId += 1;
    // no two documents are of the same moment, so their order is always known
    lastTime = Math.max(Date.now(), lastTime + 1);
    const now = new Date(lastTime).toISOString();
    const id = lastId.toString(16).padStart(24, '0');
    const row = { id, createdAt: now, updatedAt: now, ...data };
    all(collection).push({ row });
    return row;
  };

  const find = async ({
    collection,
    where,
    draft,
    sort,
    limit,
    req,
  }: Arguments): Promise<{ docs: Row[]; totalDocs: number }> => {
    // Payload puts a new context on the request it is given
    if (req !== undefined) req.context = { ...req.context };
    await moment();
    const found = all(collection)
      .map((stored) => (draft === true ? (stored.draft ?? stored.row) : stored.row))
      .filter((row) => matches(row, where));
    if (sort?.endsWith('updatedAt') === true) {
      const direction = sort.startsWith('-') ? -1 : 1;
      found.sort(
        (a, b) => direction * String(a['updatedAt']).localeCompare(String(b['updatedAt'])),
      );
    }
    if (sort === '-number') found.sort((a, b) => Number(b['number']) - Number(a['number']));
    return {
      docs: structuredClone(limit === undefined ? found : found.slice(0, limit)),
      totalDocs: found.length,
    };
  };

  const storedById = (collection: string, id: string): Stored => {
    const stored = all(collection).find(({ row }) => row.id === id);
    if (stored === undefined) throw new Error('There is no such document');
    return stored;
  };

  const payload = {
    // the newest version of a document has the id of the document here
    db: {
      findVersions: async ({ collection, where }: Arguments): Promise<{ docs: unknown[] }> => {
        await moment();
        const [{ parent }] = where?.and as [{ parent: { equals: string } }];
        const stored = storedById(collection, parent.equals);
        const version = structuredClone(stored.draft ?? stored.row);
        return { docs: [{ id: parent.equals, version }] };
      },
      updateVersion: async ({
        collection,
        id = '',
        versionData,
      }: Arguments & { versionData: { version: Row } }): Promise<void> => {
        await moment();
        const stored = storedById(collection, id);
        if (stored.draft !== undefined) stored.draft = structuredClone(versionData.version);
      },
      updateOne: async ({ collection, id = '', data = {} }: Arguments): Promise<void> => {
        await moment();
        write(storedById(collection, id).row, data);
      },
    },
    find,
    count: find,
    findByID: async ({ collection, id = '' }: Arguments): Promise<Row> => {
      await moment();
      return structuredClone(storedById(collection, id).row);
    },
    create: async ({ collection, data = {} }: Arguments): Promise<Row> => {
      await moment();
      return structuredClone(insert(collection, data));
    },
    update: async ({ collection, id, data = {}, draft }: Arguments): Promise<Row> => {
      await moment();
      const stored = all(collection).find(({ row }) => row.id === id);
      if (stored === undefined) throw new Error('There is no such document');
      const updated = {
        ...(stored.draft ?? stored.row),
        updatedAt: new Date().toISOString(),
        ...data,
      };
      if (draft === true) stored.draft = updated;
      else Object.assign(stored, { row: updated, draft: undefined });
      return structuredClone(updated);
    },
    delete: async ({ collection, id }: Arguments): Promise<void> => {
      await moment();
      collections.set(
        collection,
        all(collection).filter(({ row }) => row.id !== id),
      );
    },
  };
  return {
    payload: payload as unknown as BasePayload,
    add: insert,
    rows: (collection) => all(collection).map(({ row }) => row),
    clear: (): void => {
      collections.clear();
      // many documents at once put this ahead of the clock, which the next test reads
      lastTime = 0;
    },
  };
};

/** The two scripts and the one command the concept pages send to Redis. */
export const createInMemoryRedis = (): {
  set: (key: string, value: string) => Promise<string | null>;
  eval: (script: string, count: number, key: string, value: string) => Promise<number>;
  clear: () => void;
} => {
  const values = new Map<string, string>();
  return {
    set: (key, value): Promise<string | null> => {
      if (values.has(key)) return Promise.resolve(null);
      values.set(key, value);
      return Promise.resolve('OK');
    },
    eval: (script, _count, key, value): Promise<number> => {
      if (script.includes('INCR')) {
        const calls = Number(values.get(key) ?? 0) + 1;
        values.set(key, String(calls));
        return Promise.resolve(calls);
      }
      return Promise.resolve(values.get(key) === value && values.delete(key) ? 1 : 0);
    },
    clear: () => values.clear(),
  };
};
