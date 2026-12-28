import { takeConceptLock } from '@/features/concepts/api/concept-version';
import { ConceptPagesCollection } from '@/features/concepts/payload-cms/concept-pages-collection';
import {
  createInMemoryPayload,
  createInMemoryRedis,
} from '@/features/concepts/test-support/in-memory-payload';
import type { PayloadRequest } from 'payload';

const mockStore = createInMemoryPayload();
const mockRedis = createInMemoryRedis();

jest.mock('payload', () => ({
  APIError: class extends Error {
    public constructor(
      message: string,
      public status: number,
    ) {
      super(message);
    }
  },
}));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { FEATURE_ENABLE_CONCEPT_PAGES: true },
}));
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string, value: string): unknown => mockRedis.set(key, value),
    eval: (script: string, count: number, key: string, value: string): unknown =>
      mockRedis.eval(script, count, key, value),
  },
}));
jest.mock('@/features/concepts/api/check-concept-text', () => ({}));
jest.mock('@/features/concepts/api/concept-items', () => ({}));
jest.mock('@/features/concepts/api/concept-text-changes', () => ({}));
jest.mock('@/features/concepts/payload-cms/concept-access', () => ({}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/role-labels', () => ({
  ROLE_LABELS: {},
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({ Roles: {} }));

const OPENED = '2027-01-10T10:00:00.000Z';
const CHANGED = '2027-01-10T10:05:00.000Z';

const { hooks } = ConceptPagesCollection;

const createRequest = (context: Record<string, unknown> = {}): PayloadRequest =>
  ({ context, payload: mockStore.payload, i18n: { language: 'de' } }) as unknown as PayloadRequest;

/** What Payload runs first when an editor saves the form they opened at a time. */
const startSaving = async (request: PayloadRequest, id: string): Promise<void> => {
  await hooks?.beforeOperation?.[0]?.({
    args: { id, data: { topics: [], publishedAt: OPENED } },
    operation: 'update',
    req: request,
  } as never);
};

const addPage = (): string =>
  mockStore.add('concept-pages', { slug: 'essen', publishedAt: OPENED, topics: [] }).id;

beforeEach(() => {
  mockStore.clear();
  mockRedis.clear();
});

describe('saving the form of a concept page in the admin panel', () => {
  it('keeps everybody else from changing the text until it is saved', async () => {
    const request = createRequest();
    await startSaving(request, addPage());
    expect(await takeConceptLock('essen')).toBeUndefined();

    await hooks?.afterOperation?.[0]?.({ req: request, result: {} } as never);
    expect(await takeConceptLock('essen')).toBeDefined();
  });

  it('lets the others go on when the save fails', async () => {
    const request = createRequest();
    await startSaving(request, addPage());

    await hooks?.afterError?.[0]?.({ req: request } as never);
    expect(await takeConceptLock('essen')).toBeDefined();
  });

  it('waits for a change on the page and does not write over it', async () => {
    const id = addPage();
    const release = await takeConceptLock('essen');
    const saving = startSaving(createRequest(), id);
    await mockStore.payload.update({
      collection: 'concept-pages',
      id,
      data: { publishedAt: CHANGED },
    });
    await release?.();

    await expect(saving).rejects.toMatchObject({ status: 409 });
    expect(await takeConceptLock('essen')).toBeDefined();
  });

  it('does not wait for the lock its own caller holds', async () => {
    const id = addPage();
    await takeConceptLock('essen');
    await expect(
      startSaving(createRequest({ holdsConceptLock: true }), id),
    ).resolves.toBeUndefined();
  });
});
