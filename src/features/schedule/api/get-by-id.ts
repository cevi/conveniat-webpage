import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import type { Locale } from '@/types/types';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import { forceDynamicOnBuild } from '@/utils/is-pre-rendering';
import config from '@payload-config';
import { getPayload } from 'payload';

/**
 * Reads one block of the programme. `null` means that there is no such block, or that it is in
 * the trash: the app then tells the user it is gone and drops its offline copies. A failed read
 * must therefore throw, so the app keeps what it has.
 */
export const getById = async (
  id: string,
  locale?: Locale,
): Promise<CampScheduleEntryFrontendType | null> => {
  if (await forceDynamicOnBuild()) return null;

  const currentLocale = locale ?? (await getLocaleFromCookies());
  const payload = await getPayload({ config });

  return payload.findByID({
    collection: 'camp-schedule-entry',
    id,
    depth: 1,
    locale: currentLocale,
    fallbackLocale: 'de',
    // answers `null` for a missing block, and still throws when the read itself fails
    disableErrors: true,
  });
};
