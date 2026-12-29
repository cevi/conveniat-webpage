import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import type { OpeningHoursChange } from '@/features/map/utils/opening-hours-status';
import { openingHoursStatusOf } from '@/features/map/utils/opening-hours-status';
import { useNow } from '@/hooks/use-now';
import type { Locale, StaticTranslationString } from '@/types/types';
import type React from 'react';

const labels = {
  open: { de: 'Jetzt geöffnet', en: 'Open now', fr: 'Ouvert' },
  until: { de: 'bis {{time}}', en: 'until {{time}}', fr: 'jusqu’à {{time}}' },
  closed: { de: 'Geschlossen', en: 'Closed', fr: 'Fermé' },
  opens: { de: 'öffnet {{time}}', en: 'opens {{time}}', fr: 'ouvre {{time}}' },
} satisfies Record<string, StaticTranslationString>;

/** "20:00", or "Di 07:00" for another day. */
const momentText = ({ time, dayKey }: OpeningHoursChange, locale: Locale): string => {
  if (dayKey === undefined) return time;
  const day = new Date(`${dayKey}T12:00:00Z`).toLocaleDateString(locale, {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return `${day} ${time}`;
};

/** Whether a place is open now, on the camp's clock, and until when; nothing without hours. */
export const OpeningStatus: React.FC<{
  openingHours: CampMapAnnotationPoint['openingHours'];
  locale: Locale;
  /** follows something else on the line */
  withSeparator?: boolean;
}> = ({ openingHours, locale, withSeparator = false }) => {
  const status = openingHoursStatusOf(openingHours, useNow());
  if (status === undefined) return <></>;
  const { isOpen, changesAt } = status;
  const change =
    changesAt === undefined
      ? ''
      : ` · ${labels[isOpen ? 'until' : 'opens'][locale].replace('{{time}}', momentText(changesAt, locale))}`;

  return (
    <span className={isOpen ? 'text-green-700' : 'text-green-500'}>
      {withSeparator && '· '}
      <span className={isOpen ? 'text-conveniat-green font-semibold' : 'font-semibold'}>
        {labels[isOpen ? 'open' : 'closed'][locale]}
      </span>
      {change}
    </span>
  );
};
