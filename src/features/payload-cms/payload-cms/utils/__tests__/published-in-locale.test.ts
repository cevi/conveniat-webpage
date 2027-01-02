/** @jest-environment node */

import { PUBLISHED_IN_LOCALE } from '@/features/payload-cms/payload-cms/utils/published-in-locale';
import type { Payload } from 'payload';
// The MongoDB adapter asks this function for the path of every condition
import { getLocalizedPaths } from '../../../../../../node_modules/payload/dist/database/getLocalizedPaths.js';

// the whole of Payload, of which the function takes an error class
jest.mock('../../../../../../node_modules/payload/dist/index.js', () => ({ APIError: Error }));

const payload = {
  config: { localization: { defaultLocale: 'de', localeCodes: ['de', 'fr', 'en'] } },
} as unknown as Payload;

/** The paths MongoDB compares for the filter in a query of this locale. */
const comparedPaths = (locale: string): string[] =>
  Object.keys(PUBLISHED_IN_LOCALE).flatMap((incomingPath) =>
    getLocalizedPaths({
      fields: [{ name: '_localized_status', type: 'json', localized: true }],
      incomingPath,
      locale,
      parentIsLocalized: false,
      payload,
    }).map(({ path }) => path),
  );

describe('PUBLISHED_IN_LOCALE', () => {
  it.each(['de', 'fr', 'en'])('compares the status of the language of the query: %s', (locale) => {
    expect(comparedPaths(locale)).toEqual([`_localized_status.${locale}.published`]);
  });
});
