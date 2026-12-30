import type { Locale, StaticTranslationString } from '@/types/types';
import { campClockOf } from '@/utils/camp-clock';

const ageLabels = {
  asOf: { de: 'Stand: {{time}}', en: 'As of {{time}}', fr: 'Actualisé : {{time}}' },
  today: { de: 'heute', en: 'today', fr: 'aujourd’hui' },
  yesterday: { de: 'gestern', en: 'yesterday', fr: 'hier' },
} as const satisfies Record<string, StaticTranslationString>;

/** From here on a weekday alone could mean this week's or last week's. */
const DAYS_IN_WEEK = 7;

const dayOf = (at: Date, daysAgo: number, locale: Locale): string => {
  if (daysAgo === 0) return ageLabels.today[locale];
  if (daysAgo === 1) return ageLabels.yesterday[locale];
  const format = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(`${locale}-CH`, { timeZone: 'Europe/Zurich', ...options }).format(at);
  return daysAgo > 1 && daysAgo < DAYS_IN_WEEK
    ? format({ weekday: 'short' }).replace('.', '')
    : format({ day: 'numeric', month: 'short' });
};

/**
 * How old the programme on the phone is: "Stand: heute, 14:05", "Stand: So, 09:20" or, from a week
 * on, "Stand: 20. Juli, 09:20". On the camp's clock, like the times of the blocks.
 *
 * @param fetchedAt - When the server sent it, in milliseconds since the epoch.
 * @param now - The current time.
 * @param locale - The reader's language.
 */
export const formatProgrammeAge = (fetchedAt: number, now: Date, locale: Locale): string => {
  const at = new Date(fetchedAt);
  const { dayKey } = campClockOf(at);
  const daysAgo = Math.round(
    (Date.parse(campClockOf(now).dayKey) - Date.parse(dayKey)) / (24 * 60 * 60 * 1000),
  );
  const time = new Intl.DateTimeFormat(`${locale}-CH`, {
    timeZone: 'Europe/Zurich',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
  return ageLabels.asOf[locale].replace('{{time}}', `${dayOf(at, daysAgo, locale)}, ${time}`);
};
