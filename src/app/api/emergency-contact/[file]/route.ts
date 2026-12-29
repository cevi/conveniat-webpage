import { getAlertSettingsCached } from '@/features/payload-cms/api/cached-globals';
import type { AlertSetting } from '@/features/payload-cms/payload-types';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { emergencyContactName, toEmergencyContactFile } from '@/utils/emergency-contact';

const isLocale = (value: string | null): value is Locale =>
  value !== null && i18nConfig.locales.includes(value);

/**
 * The number of the Einsatzzentrale as a contact file. Public like the Notfall page, which shows
 * the same number to guests.
 *
 * The file name in the address is only for the phone, which shows it as the name of the download.
 * The language comes with the address and not from a cookie: Android downloads the file outside of
 * the page. `inline` makes an iPhone show the contact instead of saving a file.
 */
export const GET = async (request: Request): Promise<Response> => {
  const requested = new URL(request.url).searchParams.get('locale');
  const locale = isLocale(requested) ? requested : 'de';

  // the number is missing until an editor has saved the settings once
  const settings: Partial<AlertSetting> = await getAlertSettingsCached(locale);
  const telHref = phoneNumberToTelHref(settings.emergencyPhoneNumber ?? '');
  if (telHref === '') return new Response(undefined, { status: 404 });

  return new Response(toEmergencyContactFile(emergencyContactName[locale], telHref), {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `inline; filename="${emergencyContactName[locale]}.vcf"`,
      'Cache-Control': 'no-store',
    },
  });
};
