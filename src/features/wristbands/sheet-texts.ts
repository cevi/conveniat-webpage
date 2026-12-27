import type { NfcSheetMessages } from '@/features/wristbands/native-nfc';
import type { Locale, StaticTranslationString } from '@/types/types';

/**
 * The texts of iOS's scan sheet, which the native app shows over the page while it waits for a
 * band. The sheet is small and gone again in a moment: the page says the rest.
 */
const sheetTexts = {
  holdToRead: {
    de: 'Halte das Band ans Handy.',
    en: 'Hold the band to the phone.',
    fr: 'Approche le bracelet du téléphone.',
  },
  holdToWrite: {
    de: 'Halte das Band ans Handy und lass es dort.',
    en: 'Hold the band to the phone and keep it there.',
    fr: 'Approche le bracelet du téléphone et laisse-le là.',
  },
  keep: {
    de: 'Lass das Band am Handy …',
    en: 'Keep the band on the phone…',
    fr: 'Garde le bracelet contre le téléphone…',
  },
  read: { de: 'Band gelesen.', en: 'Band read.', fr: 'Bracelet lu.' },
  written: { de: 'Band ist bereit.', en: 'Band is ready.', fr: 'Le bracelet est prêt.' },
  cancelled: { de: 'Abgebrochen.', en: 'Cancelled.', fr: 'Annulé.' },
  failed: {
    de: 'Das hat nicht geklappt. Was zu tun ist, steht in der App.',
    en: 'That did not work. The app says what to do.',
    fr: 'Ça n’a pas marché. L’app indique quoi faire.',
  },
} satisfies Record<string, StaticTranslationString>;

/** The sheet's texts for a session that reads a band or one that writes it, in `locale`. */
export const nfcSheetMessages = (purpose: 'read' | 'write', locale: Locale): NfcSheetMessages => ({
  hold: (purpose === 'read' ? sheetTexts.holdToRead : sheetTexts.holdToWrite)[locale],
  keep: sheetTexts.keep[locale],
  done: (purpose === 'read' ? sheetTexts.read : sheetTexts.written)[locale],
  cancelled: sheetTexts.cancelled[locale],
  failed: sheetTexts.failed[locale],
});
