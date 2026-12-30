import { getEmergencyContacts } from '@/features/emergency/api/emergency-contacts';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { emergencyContactName, toEmergencyContactFile } from '@/utils/emergency-contact';

const isLocale = (value: string | null): value is Locale =>
  value !== null && i18nConfig.locales.includes(value);

/**
 * The numbers for an emergency as one contact file. Public like the Notfall page, which shows the
 * same numbers to guests.
 *
 * The file name in the address is only for the phone, which shows it as the name of the download.
 * The language comes with the address and not from a cookie: Android downloads the file outside of
 * the page. `inline` makes an iPhone show the contacts instead of saving a file.
 */
export const GET = async (request: Request): Promise<Response> => {
  const requested = new URL(request.url).searchParams.get('locale');
  const locale = isLocale(requested) ? requested : 'de';

  const numbers = await getEmergencyContacts(locale);
  const contacts = numbers
    .map(({ name, phoneNumber }) => ({ name, telHref: phoneNumberToTelHref(phoneNumber) }))
    .filter(({ telHref }) => telHref !== '');
  if (contacts.length === 0) return new Response(undefined, { status: 404 });

  return new Response(toEmergencyContactFile(contacts), {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `inline; filename="${emergencyContactName[locale]}.vcf"`,
      'Cache-Control': 'no-store',
    },
  });
};
