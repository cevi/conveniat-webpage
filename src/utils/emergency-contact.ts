import type { Locale, StaticTranslationString } from '@/types/types';

/** What the emergency number is called in the phone's address book, and so on an incoming call. */
export const emergencyContactName: StaticTranslationString = {
  de: 'conveniat27 Notfall',
  en: 'conveniat27 Emergency',
  fr: 'conveniat27 Urgence',
};

/** Where a phone finds the emergency number as a contact it can take over. */
export const emergencyContactPath = (locale: Locale): string =>
  `/api/emergency-contact/notfall.vcf?locale=${locale}`;

/** The emergency number as a contact file, in the version every phone reads. */
export const toEmergencyContactFile = (name: string, telHref: string): string =>
  [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:;${name};;;`,
    `FN:${name}`,
    `TEL;TYPE=WORK,VOICE:${telHref.replace(/^tel:/, '')}`,
    'END:VCARD',
    '',
  ].join('\r\n');
