import { recordPageChange } from '@/features/concepts/api/concept-text-changes';
import { ConceptImagesCollection } from '@/features/concepts/payload-cms/concept-images-collection';
import { createInMemoryPayload } from '@/features/concepts/test-support/in-memory-payload';
import type { PayloadRequest } from 'payload';

const mockStore = createInMemoryPayload();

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
jest.mock('server-only', () => ({}));
jest.mock('@/features/concepts/payload-cms/concept-access', () => ({}));

const { hooks } = ConceptImagesCollection;
const page = { title: 'Essen', topics: [{ key: 'essen', markdown: '![Alt](bild:alt)' }] };

let pageId: string;
let request: PayloadRequest;

const addPicture = (key: string): string =>
  mockStore.add('concept-images', { page: pageId, key, filename: `${key}.webp` }).id;

const remove = (id: string, context: Record<string, unknown> = {}): Promise<unknown> =>
  Promise.resolve(hooks?.beforeDelete?.[0]?.({ id, req: request, context } as never));

const change = (id: string, data: Record<string, unknown>): Promise<unknown> =>
  Promise.resolve(
    hooks?.beforeChange?.[0]?.({
      data,
      originalDoc: mockStore.rows('concept-images').find((image) => image.id === id),
      req: request,
    } as never),
  );

beforeEach(async () => {
  mockStore.clear();
  // the old picture was on the page and another one is there today
  const topics = [{ key: 'essen', markdown: '![Neu](bild:neu)' }];
  const live = { ...page, topics, _status: 'published', publishedAt: '2027-01-10T10:00:00.000Z' };
  const stored = mockStore.add('concept-pages', { slug: 'essen', ...live });
  pageId = stored.id;
  request = { payload: mockStore.payload, i18n: { language: 'de' } } as unknown as PayloadRequest;
  await recordPageChange(
    mockStore.payload,
    {
      pageId,
      before: { ...stored, ...page },
      after: { ...page, topics },
    },
    { authorName: 'Anna Muster' },
  );
});

describe('the pictures of a concept page', () => {
  it.each(['alt', 'neu'])('keeps «%s», which the history shows', async (key) => {
    const id = addPicture(key);
    await expect(remove(id)).rejects.toMatchObject({ status: 409 });
    await expect(change(id, { filename: 'anders.webp' })).rejects.toMatchObject({ status: 409 });
    await expect(change(id, { key: 'anders' })).rejects.toMatchObject({ status: 409 });
    // saving it as it is changes nothing that anybody sees
    await expect(change(id, { key, filename: `${key}.webp` })).resolves.toBeDefined();
  });

  it('lets an editor replace and delete one that was never on the page', async () => {
    const id = addPicture('entwurf');
    await expect(change(id, { filename: 'anders.webp' })).resolves.toBeDefined();
    await expect(remove(id)).resolves.toBeUndefined();
  });

  it('goes with its page', async () => {
    await expect(remove(addPicture('alt'), { deletesConceptPage: true })).resolves.toBeUndefined();
  });
});
