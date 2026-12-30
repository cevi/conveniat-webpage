'use client';
import { CancelledPill } from '@/components/ui/cancelled-pill';
import { ListRow } from '@/components/ui/list-row';
import { SectionLabel } from '@/components/ui/section-label';
import { useProgrammeAtPlace } from '@/features/map/hooks/use-programme-at-place';
import type { CampScheduleEntry } from '@/features/map/utils/programme-at-place';
import {
  dayKeyOf,
  findRunningBlock,
  isBlock,
  isForMyQuartier,
} from '@/features/map/utils/programme-at-place';
import { formatMinutes } from '@/features/map/utils/time-range';
import { useNow } from '@/hooks/use-now';
import type { Locale, StaticTranslationString } from '@/types/types';
import { campClockOf } from '@/utils/camp-clock';
import { isCancelled } from '@/utils/cancelled-entry';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronRight } from 'lucide-react';
import type React from 'react';

const scheduleTableTitle: StaticTranslationString = {
  de: 'Programm an diesem Ort',
  en: 'Programme at this place',
  fr: 'Programme à cet endroit',
};

const todayLabel: StaticTranslationString = {
  de: 'Heute',
  en: 'Today',
  fr: 'Aujourd’hui',
};

interface ScheduleRow {
  entry: CampScheduleEntry;
  dayKey: string;
  start: string;
  end: string;
}

/**
 * The programme at a place, one row per block and day: the slot of the user's own Quartier
 * where the Quartiere take turns, else the first. What is still to come leads, in order; what is
 * over follows. The block that runs now is left out, the teaser at the top of the place shows it.
 */
const rowsOf = (
  schedule: readonly CampScheduleEntry[],
  myQuartierIds: ReadonlySet<string>,
  now: { dayKey: string; minutes: number },
): ScheduleRow[] => {
  const running = findRunningBlock(schedule, myQuartierIds, now);
  const time = formatMinutes(now.minutes);
  const blocks = new Map<string, ScheduleRow>();
  for (const entry of schedule) {
    if (!isBlock(entry)) continue;
    const dayKey = dayKeyOf(entry);
    const [start = '', end = ''] = entry.timeslot.time.split(' - ');
    const key = `${dayKey}|${entry.title}`;
    const isMine = isForMyQuartier(entry, myQuartierIds);
    const current = blocks.get(key);
    const currentIsMine = current !== undefined && isForMyQuartier(current.entry, myQuartierIds);
    if (
      current === undefined ||
      (isMine && !currentIsMine) ||
      (!currentIsMine && start < current.start)
    ) {
      blocks.set(key, { entry, dayKey, start, end });
    }
  }

  const isOver = (row: ScheduleRow): boolean =>
    row.dayKey < now.dayKey || (row.dayKey === now.dayKey && row.end <= time);
  return [...blocks.values()]
    .filter((row) => row.entry.id !== running?.id)
    .sort(
      (a, b) =>
        Number(isOver(a)) - Number(isOver(b)) ||
        a.dayKey.localeCompare(b.dayKey) ||
        a.start.localeCompare(b.start),
    );
};

/** "Sa 24." for the day column, without the dot and comma of the long form. */
const dayLabelOf = (dayKey: string, locale: Locale): string =>
  new Date(`${dayKey}T12:00:00Z`)
    .toLocaleDateString(locale, { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
    .replace(/\.,/, '')
    .replace(',', '');

/** The programme at a place, each block a link to its page in the Programm. */
export const AnnotationScheduleTableComponent: React.FC<{
  placeId: string;
  locale: Locale;
}> = ({ placeId, locale }) => {
  const { schedule, myQuartierIds } = useProgrammeAtPlace(placeId);
  const now = campClockOf(useNow());
  const rows = rowsOf(schedule, myQuartierIds, now);

  if (rows.length === 0) return <></>;

  return (
    <section className="pt-3 pb-4">
      <SectionLabel as="h3">{scheduleTableTitle[locale]}</SectionLabel>
      <ul className="mt-1">
        {rows.map(({ entry, dayKey, start }) => (
          <li key={entry.id} className="border-line border-b last:border-b-0">
            <ListRow
              href={`/app/schedule?date=${dayKey}&id=${entry.id}`}
              className="-mx-5 min-h-[52px] w-auto gap-2.5 px-5 py-1.5"
            >
              <span className="w-16 shrink-0">
                <span className="block text-xs font-medium text-green-500">
                  {dayKey === now.dayKey ? todayLabel[locale] : dayLabelOf(dayKey, locale)}
                </span>
                <span className="block text-[15px] font-bold text-green-900 tabular-nums">
                  {start}
                </span>
              </span>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-[15px] font-semibold text-green-900',
                  isCancelled(entry) && 'text-green-700 line-through',
                )}
              >
                {entry.title}
              </span>
              {isCancelled(entry) && <CancelledPill locale={locale} />}
              <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
            </ListRow>
          </li>
        ))}
      </ul>
    </section>
  );
};
