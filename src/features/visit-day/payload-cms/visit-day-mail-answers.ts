import { formatVisitDay } from '@/features/visit-day/format-visit-day';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { PayloadRequest } from 'payload';

/** Where the request keeps the registration it is saving. */
export const PENDING_VISIT = 'visitDayPendingVisit';

/**
 * The Hof answer of a visitor without a Hof, in the relatives' word: they know the Abteilung,
 * not the Hof. It is stored in German.
 */
export const NO_HOF_ANSWER: StaticTranslationString = {
  de: 'Ohne Bezug zu einer Abteilung',
  en: 'No connection to a local group',
  fr: 'Sans lien avec un groupe local',
};

/** What {@link getVisitDayMailAnswers} reads from the registration on the request. */
export interface VisitDayMailSource {
  /** undefined for a visitor without a Hof */
  hofId: string | undefined;
  /** the Besuchstag as `YYYY-MM-DD` */
  date: string;
  /** the answers the Hof and the day are stored under */
  hofField: string;
  dayField: string;
}

/**
 * What the confirmation mail of a Besuchstag registration shows for the answers the server wrote
 * in German: the day, and that a visitor has no Hof. Empty for every other submission.
 */
export const getVisitDayMailAnswers = (
  request: Partial<Pick<PayloadRequest, 'context'>> | undefined,
  locale: Locale,
): Record<string, string> => {
  const visit = request?.context?.[PENDING_VISIT] as VisitDayMailSource | undefined;
  if (visit === undefined) return {};
  return {
    [visit.dayField]: formatVisitDay(visit.date, locale),
    ...(visit.hofId === undefined ? { [visit.hofField]: NO_HOF_ANSWER[locale] } : {}),
  };
};
