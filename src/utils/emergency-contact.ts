import type { Locale, StaticTranslationString } from '@/types/types';

/** A number the app offers for the address book of the phone. */
export interface EmergencyContact {
  name: string;
  phoneNumber: string;
}

/** What the emergency number is called in the phone's address book, and so on an incoming call. */
export const emergencyContactName: StaticTranslationString = {
  de: 'conveniat27 Notfall',
  en: 'conveniat27 Emergency',
  fr: 'conveniat27 Urgence',
};

/**
 * Where a phone finds the emergency numbers as contacts it can take over. The path ends with the name
 * of the first one, because the Android app shows the last part of it as the name of the download.
 */
export const emergencyContactPath = (locale: Locale): string =>
  `/api/emergency-contact/${encodeURIComponent(emergencyContactName[locale])}.vcf?locale=${locale}`;

/** `\`, `;`, `,` and line breaks have a meaning in a contact file. */
const escapeContactText = (text: string): string =>
  text.replaceAll(/[\\;,]/g, String.raw`\$&`).replaceAll(/\s+/g, ' ');

/** All contacts in one file, in the version every phone reads. */
export const toEmergencyContactFile = (contacts: { name: string; telHref: string }[]): string =>
  [
    ...contacts.flatMap(({ name, telHref }) => [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `N:;${escapeContactText(name)};;;`,
      `FN:${escapeContactText(name)}`,
      `TEL;TYPE=WORK,VOICE:${telHref.replace(/^tel:/, '')}`,
      'END:VCARD',
    ]),
    '',
  ].join('\r\n');
