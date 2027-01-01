// The canonical and language links in the `<head>` of a CMS page.
jest.mock('server-only', () => ({}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): { debug: () => void } => ({ debug: (): void => {} }),
}));
jest.mock('@/utils/tracing-helpers', () => ({
  withSpan: <T>(_name: string, run: () => Promise<T>): Promise<T> => run(),
}));
jest.mock('@/utils/has-permissions', () => ({ hasPermissions: (): boolean => true }));
jest.mock('@/features/payload-cms/converters/generic-page', () => ({
  GenericPageConverter: 'generic-page-converter',
}));
jest.mock('next/cache', () => ({ cacheLife: (): void => {}, cacheTag: (): void => {} }));

interface StoredPage {
  id: string;
  internalPageName: string;
  slugs: Record<string, string>;
  published: string[];
}
const mockPages: StoredPage[] = [];

// Answers like Payload: a localized field is a plain value in one locale, and keyed by locale
// when read with `locale: 'all'`.
const mockRead = (page: StoredPage, locale: string): Record<string, unknown> => {
  const status = (l: string): object => ({ published: page.published.includes(l) });
  return {
    id: page.id,
    internalPageName: page.internalPageName,
    seo: { urlSlug: locale === 'all' ? page.slugs : page.slugs[locale] },
    _localized_status:
      locale === 'all'
        ? Object.fromEntries(['de', 'fr', 'en'].map((l) => [l, status(l)]))
        : status(locale),
  };
};

interface Query {
  id: string;
  locale: string;
  where: { and: Record<string, { equals: unknown }>[] };
}

jest.mock('payload', () => ({
  getPayload: (): unknown =>
    Promise.resolve({
      find: ({ locale, where }: Query): unknown => {
        const [field, condition] = Object.entries(where.and[0] ?? {})[0] ?? [];
        const documents = mockPages
          .filter((page) => page.published.includes(locale))
          .filter((page) =>
            field === 'seo.urlSlug'
              ? page.slugs[locale] === condition?.equals
              : page.internalPageName === condition?.equals,
          )
          .map((page) => mockRead(page, locale));
        return Promise.resolve({ docs: documents });
      },
      findByID: ({ id, locale }: Query): unknown => {
        const page = mockPages.find((candidate) => candidate.id === id);
        return Promise.resolve(page === undefined ? null : mockRead(page, locale));
      },
    }),
}));

import GenericPage from '@/features/payload-cms/page-layouts/generic-page';
import type { Locale } from '@/types/types';
import type { Metadata } from 'next';

const alternatesOf = async (locale: Locale, slug: string): Promise<Metadata['alternates']> => {
  const metadata = await GenericPage.generateMetadata?.({
    locale,
    slugs: [slug],
    isPreview: false,
    previewDocumentId: undefined,
  });
  return metadata?.alternates;
};

describe('the language links of a CMS page', () => {
  beforeEach(() => {
    mockPages.length = 0;
  });

  it('are its own when another published page has the same internal name', async () => {
    mockPages.push(
      {
        id: 'visit',
        internalPageName: 'New Page',
        slugs: { de: 'besuchstag', fr: 'visite' },
        published: ['de', 'fr'],
      },
      {
        id: 'press',
        internalPageName: 'New Page',
        slugs: { de: 'medien', fr: 'presse', en: 'press' },
        published: ['de', 'fr', 'en'],
      },
    );

    expect(await alternatesOf('de', 'besuchstag')).toEqual({
      canonical: '/besuchstag',
      languages: { de: '/besuchstag', fr: '/fr/visite', 'x-default': '/besuchstag' },
    });
    expect(await alternatesOf('fr', 'presse')).toEqual({
      canonical: '/fr/presse',
      languages: {
        de: '/medien',
        fr: '/fr/presse',
        en: '/en/press',
        'x-default': '/medien',
      },
    });
  });

  it('leave out a language the page is not published in', async () => {
    mockPages.push({
      id: 'visit',
      internalPageName: 'Besuchstag',
      slugs: { de: 'besuchstag', fr: 'visite', en: 'slug-j1lyas7h' },
      published: ['de', 'fr'],
    });

    const alternates = await alternatesOf('de', 'besuchstag');
    expect(alternates?.languages).not.toHaveProperty('en');
  });

  it('leave out a published language without a slug', async () => {
    mockPages.push({
      id: 'visit',
      internalPageName: 'Besuchstag',
      slugs: { de: 'besuchstag' },
      published: ['de', 'fr'],
    });

    const alternates = await alternatesOf('de', 'besuchstag');
    expect(alternates?.languages).not.toHaveProperty('fr');
  });
});
