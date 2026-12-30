import type { Locale } from '@/types/types';

/** "Sa., 24.07., 15:00": the day and the time on the camp's clock, in one language. */
export const formatCampMoment = (moment: Date, locale: Locale): string =>
  new Intl.DateTimeFormat(`${locale}-CH`, {
    timeZone: 'Europe/Zurich',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(moment);
