import type { Locale } from '@/types/types';

/** What the dialogs about moving and cancelling an entry say about its people and their push. */
export const peopleMessage = (
  locale: Locale,
  { affected, reached }: { affected: number; reached: number },
): string =>
  ({
    de: `${String(affected)} ${affected === 1 ? 'Person hat' : 'Personen haben'} eine Erinnerung oder ${affected === 1 ? 'ist' : 'sind'} eingeschrieben. ${String(reached)} davon ${reached === 1 ? 'bekommt' : 'bekommen'} einen Push.`,
    en: `${String(affected)} ${affected === 1 ? 'person has' : 'people have'} a reminder or ${affected === 1 ? 'is' : 'are'} enrolled. ${String(reached)} of them ${reached === 1 ? 'gets' : 'get'} a push.`,
    fr: `${String(affected)} ${affected === 1 ? 'personne a un rappel ou est inscrite' : 'personnes ont un rappel ou sont inscrites'}. ${String(reached)} ${reached === 1 ? 'recevra' : 'recevront'} un push.`,
  })[locale];

/** The rest of a button that also sends the push: "und 4 Personen benachrichtigen". */
export const andNotifyLabel = (locale: Locale, count: number): string =>
  ({
    de: `und ${String(count)} ${count === 1 ? 'Person' : 'Personen'} benachrichtigen`,
    en: `and notify ${String(count)} ${count === 1 ? 'person' : 'people'}`,
    fr: `et prévenir ${String(count)} ${count === 1 ? 'personne' : 'personnes'}`,
  })[locale];

export const notifiedMessage = (locale: Locale, count: number): string =>
  ({
    de: `Push an ${String(count)} ${count === 1 ? 'Person' : 'Personen'} gesendet.`,
    en: `Push sent to ${String(count)} ${count === 1 ? 'person' : 'people'}.`,
    fr: `Push envoyé à ${String(count)} ${count === 1 ? 'personne' : 'personnes'}.`,
  })[locale];
