jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('next/cache', () => ({ cacheLife: (): void => {}, cacheTag: (): void => {} }));
jest.mock('@/utils/tracing-helpers', () => ({
  withSpan: <T>(_name: string, run: () => Promise<T>): Promise<T> => run(),
}));
const mockWarn = jest.fn();
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({
    warn: (...parameters: unknown[]): unknown => mockWarn(...parameters),
  }),
}));

const mockFind = jest.fn();
jest.mock('payload', () => ({
  getPayload: (): Promise<{ find: jest.Mock }> => Promise.resolve({ find: mockFind }),
}));

import { resolveRichTextLinks } from '@/features/payload-cms/payload-cms/utils/resolve-rich-text-links';

const PRIVACY = '66f1a0c2b7e4d9a1c3e5f701';
const GERMAN_ONLY = '66f1a0c2b7e4d9a1c3e5f702';
const DRAFT = '66f1a0c2b7e4d9a1c3e5f703';
const LEAFLET = '66f1a0c2b7e4d9a1c3e5f704';

/** What is published, by id and language. */
const PUBLISHED: Record<string, Record<string, object>> = {
  [PRIVACY]: {
    de: { id: PRIVACY, seo: { urlSlug: 'datenschutz' } },
    fr: { id: PRIVACY, seo: { urlSlug: 'protection-des-donnees' } },
  },
  [GERMAN_ONLY]: { de: { id: GERMAN_ONLY, seo: { urlSlug: 'packliste' } } },
};

const link = (value: string | object, more: object = {}, relationTo = 'generic-page'): object => ({
  type: 'link',
  fields: { linkType: 'internal', newTab: true, doc: { relationTo, value }, ...more },
  children: [{ type: 'text', text: 'Link' }],
});
/** A target as an older text can hold it: the whole document of back then. */
const copyOf = (id: string): object => ({
  id,
  seo: { urlSlug: 'alte-adresse' },
  authors: [{ email: 'beispiel@example.org' }],
});
const richText = (node: object): object => ({
  root: { children: [{ type: 'paragraph', children: [node] }] },
});
const fieldsOf = (node: object): object => (node as { fields: object }).fields;

describe('resolveRichTextLinks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFind.mockImplementation(
      ({ collection, where, locale }: { collection: string; where: object; locale: string }) => {
        if (collection === 'documents') {
          return Promise.resolve({
            docs: [{ id: LEAFLET, filename: 'a.pdf', url: '/api/documents/file/a.pdf' }],
          });
        }
        // a page is only ever asked for in its published state
        const [byId, published] = (where as { and: [{ id: { equals: string } }, object] }).and;
        expect(published).toEqual({ _localized_status: { equals: { published: true } } });
        const page = PUBLISHED[byId.id.equals]?.[locale];
        return Promise.resolve({ docs: page === undefined ? [] : [page] });
      },
    );
  });

  it('resolves the links in the messages, labels and nested blocks of a form', async () => {
    const message = link(PRIVACY);
    const label = link(PRIVACY, { fragment: '#kontakt' });
    const nested = link(LEAFLET, {}, 'documents');
    const confirmation = link(PRIVACY);
    await resolveRichTextLinks(
      {
        sections: [
          {
            formSection: {
              fields: [
                { blockType: 'message', message: richText(message) },
                { blockType: 'checkbox', label: richText(label) },
                {
                  blockType: 'conditionedBlock',
                  fields: [{ blockType: 'message', message: richText(nested) }],
                },
              ],
            },
          },
        ],
        confirmationMessage: richText(confirmation),
      },
      'de',
    );

    // the address is all that is left of the target
    expect(fieldsOf(message)).toEqual({ linkType: 'custom', newTab: true, url: '/datenschutz' });
    expect(fieldsOf(label)).toMatchObject({ url: '/datenschutz#kontakt' });
    expect(fieldsOf(nested)).toEqual({
      linkType: 'custom',
      newTab: true,
      url: '/api/documents/file/a.pdf',
    });
    expect(fieldsOf(confirmation)).toMatchObject({ url: '/datenschutz' });
  });

  it('opens a page in the language of the reader, and in German when it has no other', async () => {
    const translated = link(PRIVACY);
    const germanOnly = link(GERMAN_ONLY);
    await resolveRichTextLinks([translated, germanOnly], 'fr');

    expect(fieldsOf(translated)).toMatchObject({ url: '/fr/protection-des-donnees' });
    expect(fieldsOf(germanOnly)).toMatchObject({ url: '/packliste' });
  });

  it('leaves a link to a page that is not published or deleted unresolved', async () => {
    const draft = link(DRAFT);
    await resolveRichTextLinks(richText(draft), 'fr');

    expect(draft).toEqual(link(DRAFT));
  });

  it('hands on nothing of a target that is stored as a copy', async () => {
    const published = link(copyOf(PRIVACY));
    const draft = link(copyOf(DRAFT));
    await resolveRichTextLinks([published, draft], 'fr');

    expect(fieldsOf(published)).toEqual({
      linkType: 'custom',
      newTab: true,
      url: '/fr/protection-des-donnees',
    });
    expect(draft).toEqual(link(DRAFT));
  });

  it('keeps the other links when one target cannot be read', async () => {
    const broken = link(LEAFLET, {}, 'documents');
    const fine = link(PRIVACY);
    const answer = mockFind.getMockImplementation() as (query: object) => unknown;
    mockFind.mockImplementation((query: { collection: string }) =>
      query.collection === 'documents' ? Promise.reject(new Error('down')) : answer(query),
    );
    await resolveRichTextLinks([broken, fine], 'de');

    expect(broken).toEqual(link(LEAFLET, {}, 'documents'));
    expect(fieldsOf(fine)).toMatchObject({ url: '/datenschutz' });
    expect(mockWarn).toHaveBeenCalledTimes(1);
  });

  it('ignores a form that has no texts', async () => {
    await resolveRichTextLinks([undefined, 'an id', { sections: null }], 'de');
    expect(mockFind).not.toHaveBeenCalled();
  });
});
