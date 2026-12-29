import { findEmergencyCards } from '@/features/emergency/api/emergency-cards';
import { getAlertSettingsCached } from '@/features/payload-cms/api/cached-globals';
import type { AlertSetting } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import type { EmergencyContact } from '@/utils/emergency-contact';
import { emergencyContactName } from '@/utils/emergency-contact';

/**
 * The numbers the app offers for the address book: the Einsatzzentrale and the psychological help.
 *
 * The heart with hands marks the card of the psychological help. Only a card with a single number
 * counts, as on the emergency page, where such a row dials. Without a number of the Einsatzzentrale
 * there are no contacts at all.
 */
export const getEmergencyContacts = async (locale: Locale): Promise<EmergencyContact[]> => {
  const [settings, cards] = await Promise.all([
    // the number is missing until an editor has saved the settings once
    getAlertSettingsCached(locale) as Promise<Partial<AlertSetting>>,
    findEmergencyCards(locale),
  ]);
  const emergencyPhoneNumber = settings.emergencyPhoneNumber ?? '';
  if (emergencyPhoneNumber === '') return [];

  const help = cards.find(
    ({ icon, phoneNumbers }) => icon === 'HeartHandshake' && phoneNumbers.length === 1,
  );
  const helpNumber = help?.phoneNumbers[0]?.number;
  return [
    { name: emergencyContactName[locale], phoneNumber: emergencyPhoneNumber },
    ...(help === undefined || helpNumber === undefined
      ? []
      : [{ name: `conveniat27 ${help.title}`, phoneNumber: helpNumber }]),
  ];
};
