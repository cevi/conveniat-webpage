interface Registration {
  id: string;
  submissionId: string;
  counter: number;
}

/** The registrations in Postgres; the next number of a Hof is its highest one plus one. */
const registrations: Registration[] = [];
let nextBillNumber = 1;
const visitDayRegistration = {
  aggregate: (): unknown => ({
    _max: { counter: Math.max(0, ...registrations.map((registration) => registration.counter)) },
  }),
  create: ({ data }: { data: { submissionId: string; counter: number } }): unknown => {
    const billNumber = nextBillNumber++;
    const id = `registration-${String(billNumber)}`;
    registrations.push({ id, submissionId: data.submissionId, counter: data.counter });
    return { id, billNumber };
  },
  deleteMany: ({ where }: { where: { submissionId: string } }): unknown => {
    const kept = registrations.filter((entry) => entry.submissionId !== where.submissionId);
    registrations.splice(0, registrations.length, ...kept);
    return {};
  },
};
const visitDayVisitor = { count: (): number => 0 };
const fakePrisma = {
  visitDayRegistration,
  $transaction: async (work: (transaction: unknown) => Promise<unknown>): Promise<unknown> =>
    work({ $executeRaw: jest.fn(), visitDayVisitor, visitDayRegistration }),
};

// read lazily: the mock factory runs before the constants above are initialised
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  get default(): typeof fakePrisma {
    return fakePrisma;
  },
}));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
// the mail of the bill reaches the Redis client, which would keep the test process alive
jest.mock('@/lib/db/redis', () => ({ __esModule: true, default: {} }));
jest.mock('payload', () => ({ APIError: class extends Error {} }));

import { PENDING_VISIT } from '@/features/visit-day/payload-cms/visit-day-mail-answers';
import { reserveVisitDayPlaces } from '@/features/visit-day/payload-cms/visit-day-submission-hooks';
import type { PayloadRequest } from 'payload';

type Stored = Record<string, unknown> & { id: string };

/** Keeps the documents, and like the real collection takes a registration number only once. */
const fakeStore = (): {
  payload: PayloadRequest['payload'];
  documents: (collection: string) => Stored[];
  failOnce: (operation: string) => void;
} => {
  const store = new Map<string, Stored[]>();
  const failing = new Set<string>();
  const documents = (collection: string): Stored[] => store.get(collection) ?? [];
  const attempt = (operation: string): void => {
    if (failing.delete(operation)) throw new Error('connection closed');
  };
  let nextId = 1;
  const payload = {
    findGlobal: () =>
      Promise.resolve({
        entryFee: 15,
        lunchFee: 5,
        railTicketPrice: 69,
        vatRate: 8.1,
        invoiceNumberPrefix: 'BT{{year}}-',
        paymentDeadlineDays: 30,
      }),
    // eslint-disable-next-line @typescript-eslint/require-await
    create: async ({ collection, data }: { collection: string; data: object }) => {
      attempt(`create ${collection}`);
      const created: Stored = { ...data, id: `${collection}-${String(nextId++)}` };
      const number = created['registrationNumber'];
      if (
        number !== undefined &&
        documents(collection).some((entry) => entry['registrationNumber'] === number)
      ) {
        throw new Error('E11000 duplicate key error');
      }
      store.set(collection, [...documents(collection), created]);
      return created;
    },
    find: ({
      collection,
      where,
    }: {
      collection: string;
      where: Record<string, { equals: unknown }>;
    }) =>
      Promise.resolve({
        docs: documents(collection).filter((entry) =>
          Object.entries(where).every(([field, { equals }]) => entry[field] === equals),
        ),
      }),
    // eslint-disable-next-line @typescript-eslint/require-await
    delete: async ({
      collection,
      id,
      where,
    }: {
      collection: string;
      id?: string;
      where?: { bill: { equals: string } };
    }) => {
      attempt(`delete ${collection}`);
      store.set(
        collection,
        documents(collection).filter((entry) =>
          id === undefined ? entry['bill'] !== where?.bill.equals : entry.id !== id,
        ),
      );
    },
    db: { updateOne: () => Promise.resolve({}) },
    jobs: {
      // eslint-disable-next-line @typescript-eslint/require-await
      queue: async () => {
        attempt('queue');
      },
    },
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  } as unknown as PayloadRequest['payload'];
  return { payload, documents, failOnce: (operation) => failing.add(operation) };
};

/** Saves the submission of a family visiting Cevi Uster. */
const register = async (
  payload: PayloadRequest['payload'],
  submissionId: string,
): Promise<unknown> =>
  await reserveVisitDayPlaces({
    doc: { id: submissionId, submissionData: [] },
    operation: 'create',
    req: {
      payload,
      locale: 'de',
      context: {
        [PENDING_VISIT]: {
          date: '2027-07-28',
          hofId: 'uster',
          hofEventId: '5321',
          persons: 2,
          children: 0,
          withLunch: true,
          capacity: 500,
          locale: 'de',
          numberField: 'anmeldenummer',
          bill: {},
        },
      },
    },
  } as never);

beforeEach(() => {
  registrations.length = 0;
  nextBillNumber = 1;
});

describe('a Besuchstag registration that fails after its bill was written', () => {
  it.each([
    ['the history of the bill', 'create visit-day-bill-events'],
    ['the job that mails it', 'queue'],
  ])('leaves no bill behind when %s fails', async (_, operation) => {
    const { payload, documents, failOnce } = fakeStore();
    failOnce(operation);

    await expect(register(payload, 'submission-1')).rejects.toThrow('nicht gespeichert');

    expect(registrations).toEqual([]);
    expect(documents('visit-day-bills')).toEqual([]);
    expect(documents('visit-day-bill-events')).toEqual([]);
  });

  it('lets the next visitor of the same Hof register', async () => {
    const { payload, documents, failOnce } = fakeStore();
    failOnce('queue');
    await expect(register(payload, 'submission-1')).rejects.toThrow();

    await register(payload, 'submission-2');

    expect(registrations).toHaveLength(1);
    expect(documents('visit-day-bills')).toMatchObject([{ submission: 'submission-2' }]);
  });

  it('keeps the number of a bill that cannot be deleted, so the next visitor gets another', async () => {
    const { payload, documents, failOnce } = fakeStore();
    failOnce('queue');
    failOnce('delete visit-day-bills');
    await expect(register(payload, 'submission-1')).rejects.toThrow();

    await register(payload, 'submission-2');

    expect(documents('visit-day-bills')).toHaveLength(2);
  });
});
