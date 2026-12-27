import {
  migrateFormRedirectUrls,
  redirectUrlForLocale,
} from '@/features/payload-cms/payload-cms/initialization/migrate-form-redirect-url';
import type { BasePayload } from 'payload';

jest.mock('@/features/payload-cms/payload-cms/locales', () => ({
  LOCALE: { DE: 'de', FR: 'fr', EN: 'en' },
  enabledLocales: ['de', 'fr', 'en'],
}));

jest.mock('@/types/types', () => ({ i18nConfig: { defaultLocale: 'de' } }));

describe('redirectUrlForLocale', () => {
  it.each([
    ['/danke', 'de', '/danke'],
    ['/danke', 'fr', '/fr/danke'],
    ['/danke?id=1', 'en', '/en/danke?id=1'],
    ['/', 'fr', '/fr'],
    ['/?id=1', 'fr', '/fr?id=1'],
    ['/fr/merci', 'en', '/fr/merci'],
    ['/de/danke', 'fr', '/de/danke'],
    ['/details', 'fr', '/fr/details'],
    ['https://example.org/danke', 'fr', 'https://example.org/danke'],
    ['//example.org/danke', 'fr', '//example.org/danke'],
  ] as const)('%s in %s is %s', (url, locale, expected) => {
    expect(redirectUrlForLocale(url, locale)).toBe(expected);
  });
});

/** A raw Mongo collection holding `documents`, as the migration reads and writes it. */
const collectionOf = (
  documents: Record<string, unknown>[],
): { find: jest.Mock; updateOne: jest.Mock } => ({
  find: jest.fn().mockReturnValue(documents),
  updateOne: jest.fn().mockResolvedValue({}),
});

describe('migrateFormRedirectUrls', () => {
  it('gives forms and their versions one address per language, once', async () => {
    const forms = collectionOf([
      { _id: 'a', redirect: { url: '/danke' } },
      { _id: 'b', redirect: { url: { de: '/danke', fr: '/fr/merci', en: '/en/thanks' } } },
    ]);
    const versions = collectionOf([{ _id: 'v', version: { redirect: { url: 'https://x.ch' } } }]);
    const payload = {
      db: {
        collections: { forms: { collection: forms } },
        versions: { forms: { collection: versions } },
      },
      logger: { info: jest.fn(), error: jest.fn() },
    } as unknown as BasePayload;

    await migrateFormRedirectUrls(payload);

    expect(forms.updateOne).toHaveBeenCalledTimes(1);
    expect(forms.updateOne).toHaveBeenCalledWith(
      { _id: 'a' },
      { $set: { 'redirect.url': { de: '/danke', fr: '/fr/danke', en: '/en/danke' } } },
    );
    expect(versions.updateOne).toHaveBeenCalledWith(
      { _id: 'v' },
      {
        $set: {
          'version.redirect.url': { de: 'https://x.ch', fr: 'https://x.ch', en: 'https://x.ch' },
        },
      },
    );
  });

  it('migrates the other documents and then fails, so the next start retries the failed one', async () => {
    const forms = collectionOf([
      { _id: 'a', redirect: { url: '/danke' } },
      { _id: 'b', redirect: { url: '/merci' } },
    ]);
    forms.updateOne.mockRejectedValueOnce(new Error('write conflict'));
    const versions = collectionOf([{ _id: 'v', version: { redirect: { url: '/danke' } } }]);
    const payload = {
      db: {
        collections: { forms: { collection: forms } },
        versions: { forms: { collection: versions } },
      },
      logger: { info: jest.fn(), error: jest.fn() },
    } as unknown as BasePayload;

    await expect(migrateFormRedirectUrls(payload)).rejects.toThrow('1 form documents');

    expect(forms.updateOne).toHaveBeenCalledTimes(2);
    expect(versions.updateOne).toHaveBeenCalledTimes(1);
  });
});
