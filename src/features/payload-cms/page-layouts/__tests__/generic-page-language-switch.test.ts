// Where a page address leads when its slug belongs to other languages than the one it names, as
// the language switch produces them: it replaces the prefix and keeps the slug.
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
jest.mock('@/features/payload-cms/utils/metadata-helper', () => ({
  localizedPagePath: (locale: string, slug: string): string =>
    locale === 'de' ? `/${slug}` : `/${locale}/${slug}`,
}));
jest.mock('@/features/payload-cms/converters/generic-page', () => ({
  GenericPageConverter: 'generic-page-converter',
}));
jest.mock('next/cache', () => ({ cacheLife: (): void => {}, cacheTag: (): void => {} }));
jest.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('not found');
  },
  redirect: (path: string): never => {
    throw new Error(`redirect to ${path}`);
  },
}));

type Slugs = Record<string, string>;
const mockPages: { id: string; slugs: Slugs }[] = [];

// Answers like Payload: one locale per read, and only the selected fields next to the id.
const mockDocument = (
  page: { id: string; slugs: Slugs },
  locale: string,
  select: Record<string, unknown>,
): Record<string, unknown> => {
  const fields: Record<string, unknown> = {
    _locale: locale,
    _localized_status: { published: page.slugs[locale] !== undefined },
    content: {},
    seo: { urlSlug: page.slugs[locale] },
  };
  return {
    id: page.id,
    ...Object.fromEntries(Object.entries(fields).filter(([name]) => name in select)),
  };
};

interface Read {
  id: string;
  locale: string;
  select: Record<string, unknown>;
  where: { and: Record<string, { equals: unknown }>[] };
}

jest.mock('payload', () => ({
  getPayload: (): unknown =>
    Promise.resolve({
      find: ({ locale, select, where }: Read): unknown => {
        const slug = where.and[0]?.['seo.urlSlug']?.equals;
        const found = mockPages.filter((page) => page.slugs[locale] === slug);
        return Promise.resolve({ docs: found.map((page) => mockDocument(page, locale, select)) });
      },
      findByID: ({ id, locale, select }: Read): unknown => {
        const page = mockPages.find((candidate) => candidate.id === id);
        return page === undefined
          ? Promise.reject(new Error('Not Found'))
          : Promise.resolve(mockDocument(page, locale, select));
      },
    }),
}));

import GenericPage from '@/features/payload-cms/page-layouts/generic-page';
import type { Locale, LocalizedCollectionPage } from '@/types/types';

const open = async (locale: Locale, slug: string): Promise<unknown> =>
  await (GenericPage as unknown as (properties: LocalizedCollectionPage) => Promise<unknown>)({
    locale,
    slugs: [slug],
    renderInPreviewMode: false,
    previewDocumentId: undefined,
    searchParams: Promise.resolve({}),
  });

describe('an address with the slug of another language', () => {
  beforeEach(() => {
    mockPages.length = 0;
  });

  it('leads to the page when one other language has the slug', async () => {
    mockPages.push({ id: 'contact', slugs: { de: 'kontakt', fr: 'contact', en: 'contact' } });

    await expect(open('fr', 'kontakt')).rejects.toThrow('redirect to /fr/contact');
  });

  it('leads to the page when both other languages have the slug', async () => {
    mockPages.push({ id: 'contact', slugs: { de: 'kontakt', fr: 'contact', en: 'contact' } });

    await expect(open('de', 'contact')).rejects.toThrow('redirect to /kontakt');
  });

  it('prefers the German page when the slug belongs to two pages', async () => {
    mockPages.push(
      { id: 'french', slugs: { de: 'anreise', fr: 'plan', en: 'travel' } },
      { id: 'german', slugs: { de: 'plan', fr: 'carte', en: 'map' } },
    );

    await expect(open('en', 'plan')).rejects.toThrow('redirect to /en/map');
  });
});
