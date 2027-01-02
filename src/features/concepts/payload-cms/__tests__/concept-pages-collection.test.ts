import { takeConceptLock } from '@/features/concepts/api/concept-version';
import { ConceptPagesCollection } from '@/features/concepts/payload-cms/concept-pages-collection';
import {
  createInMemoryPayload,
  createInMemoryRedis,
} from '@/features/concepts/test-support/in-memory-payload';
import type { PayloadRequest, RelationshipField } from 'payload';

const mockStore = createInMemoryPayload();
const mockRedis = createInMemoryRedis();
const mockRecordPageChange = jest.fn();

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
jest.mock('@/features/concepts/api/concept-items', () => ({ syncConceptItems: jest.fn() }));
jest.mock('@/features/concepts/api/concept-text-changes', () => ({
  NOBODY: { authorName: 'System' },
  recordPageChange: (...change: unknown[]): unknown => mockRecordPageChange(...change),
}));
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
  mockRecordPageChange.mockReset();
});

const save = async (id: string, data: Record<string, unknown>): Promise<void> => {
  const request = createRequest();
  let changed = data;
  for (const hook of hooks?.beforeChange ?? []) {
    changed = (await hook({
      data: changed,
      originalDoc: { id },
      req: request,
    } as never)) as never;
  }
  const saved = await mockStore.payload.update({
    collection: 'concept-pages',
    id,
    data: changed,
    draft: data['_status'] === 'draft',
  });
  for (const hook of hooks?.afterChange ?? []) await hook({ doc: saved, req: request } as never);
};

describe('the history of a page that is saved', () => {
  it('holds what the readers saw before and what they see now', async () => {
    const id = addPage();
    await save(id, { title: 'Entwurf', _status: 'draft' });
    await save(id, { title: 'Neu', _status: 'published' });
    const [, change] = mockRecordPageChange.mock.lastCall as [unknown, Record<string, unknown>];
    expect(change).toMatchObject({
      pageId: id,
      before: { slug: 'essen' },
      after: { title: 'Neu' },
    });
    expect(change['before']).not.toHaveProperty('title');
  });

  it('starts when the page is published for the first time', async () => {
    const { id } = mockStore.add('concept-pages', { slug: 'neu', topics: [] });
    await save(id, { title: 'Entwurf', _status: 'draft' });
    expect(mockRecordPageChange).not.toHaveBeenCalled();
    await save(id, { title: 'Neu', _status: 'published' });
    const [, change] = mockRecordPageChange.mock.lastCall as [unknown, Record<string, unknown>];
    expect(change).toMatchObject({ before: undefined, after: { title: 'Neu' } });
  });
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

/** What the field "Variante von" of a page lets an editor choose from. */
const offeredTo = async (id: string): Promise<unknown> => {
  const field = ConceptPagesCollection.fields.find(
    (one) => 'name' in one && one.name === 'variantOf',
  ) as RelationshipField;
  if (typeof field.filterOptions !== 'function') throw new Error('The field has no filter');
  return await field.filterOptions({ id, req: createRequest() } as never);
};

describe('the page a variant belongs to', () => {
  it('can not be chosen on a page that has variants of its own', async () => {
    const main = addPage();
    const other = addPage();
    mockStore.add('concept-pages', { slug: 'variante', variantOf: main, topics: [] });
    await expect(offeredTo(main)).resolves.toBe(false);
    await expect(offeredTo(other)).resolves.not.toBe(false);
  });
});
