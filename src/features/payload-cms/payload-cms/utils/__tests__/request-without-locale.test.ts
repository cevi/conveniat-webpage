/** @jest-environment node */

// Payload does not export the function, and it is what `patches/payload.patch` changes
import { sanitizeLocales } from '../../../../../../node_modules/payload/dist/utilities/addLocalesToRequest.js';

const localization = {
  defaultLocale: 'de',
  fallback: false,
  localeCodes: ['de', 'en', 'fr'],
  locales: [{ code: 'de' }, { code: 'en' }, { code: 'fr' }],
} as unknown as Parameters<typeof sanitizeLocales>[0]['localization'];

/** The language Payload works with for a REST request with this `?locale=`. */
const localeOf = (locale: string | null): string | undefined =>
  sanitizeLocales({
    fallbackLocale: null,
    locale: locale as string,
    localization,
  }).locale;

describe('the language of a REST request', () => {
  // the delete dialog of the admin panel sends none
  it('is German when the request names none', () => {
    expect(localeOf(null)).toBe('de');
  });

  it('is the one the request names', () => {
    expect(localeOf('fr')).toBe('fr');
    expect(localeOf('all')).toBe('all');
  });
});
