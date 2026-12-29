/** @jest-environment node */
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { GOOGLE_TRANSLATE_API_KEY: 'key' },
}));

import { translateTextsKeepingNames } from '@/features/payload-cms/payload-cms/services/google-translate';

/**
 * Stands in for Google: writes everything in capitals but the tags, the entities and what is
 * marked as not to be translated.
 */
const shout = (html: string): string =>
  html.replaceAll(/<span translate="no">.*?<\/span>|<[^>]*>|&[^;]+;|[^&<]+/gu, (part) =>
    /^[&<]/.test(part) ? part : part.toUpperCase(),
  );

const translate = async (text: string, names: string[]): Promise<string | undefined> => {
  const results = await translateTextsKeepingNames([text], 'fr', 'de', names);
  return results[0]?.translatedText;
};

describe('translating a text with names in it', () => {
  beforeEach(() => {
    jest.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      const { q } = JSON.parse(init?.body as string) as { q: string[] };
      return Promise.resolve(
        Response.json({
          data: { translations: q.map((text) => ({ translatedText: shout(text) })) },
        }),
      );
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps the names and translates the rest', async () => {
    await expect(translate('Mira geht zu Greif.', ['Greif', 'Mira'])).resolves.toBe(
      'Mira GEHT ZU Greif.',
    );
  });

  it('keeps the longest name and no part of another word', async () => {
    await expect(
      translate('Der rote Ritter greift an.', ['Ritter', 'Der rote Ritter', 'Greif']),
    ).resolves.toBe('Der rote Ritter GREIFT AN.');
  });

  it('gives back paragraphs and special characters as they were', async () => {
    await expect(translate('Mira & Co.\n\n5 < 7 "ja"', ['Mira'])).resolves.toBe(
      'Mira & CO.\n\n5 < 7 "JA"',
    );
  });

  it('takes a name with special characters literally', async () => {
    await expect(translate('Frau (B.) lacht', ['Frau (B.)'])).resolves.toBe('Frau (B.) LACHT');
  });
});
