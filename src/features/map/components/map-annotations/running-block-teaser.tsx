import { useProgrammeAtPlace } from '@/features/map/hooks/use-programme-at-place';
import { dayKeyOf, findRunningBlock } from '@/features/map/utils/programme-at-place';
import { useNow } from '@/hooks/use-now';
import type { Locale, StaticTranslationString } from '@/types/types';
import { campClockOf } from '@/utils/camp-clock';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const runningLabel: StaticTranslationString = {
  de: 'Läuft',
  en: 'Running',
  fr: 'En cours',
};

/** The block that runs at a place now, as a link to its page; nothing while none does. */
export const RunningBlockTeaser: React.FC<{ placeId: string; locale: Locale }> = ({
  placeId,
  locale,
}) => {
  const { schedule, myQuartierIds } = useProgrammeAtPlace(placeId);
  const running = findRunningBlock(schedule, myQuartierIds, campClockOf(useNow()));
  if (running === undefined) return <></>;

  return (
    <Link
      href={`/app/schedule?date=${dayKeyOf(running)}&id=${running.id}`}
      className="focus-visible:focus-ring-inset bg-live-soft border-live-line text-live-text mt-3 flex min-h-[44px] items-center gap-[8px] rounded-xl border px-[10px] py-[6px] text-[14px] leading-[20px]"
    >
      <span className="bg-live h-2 w-2 shrink-0 rounded-full" aria-hidden="true" />
      <span className="line-clamp-2 min-w-0 flex-1">
        <b className="font-semibold">{runningLabel[locale]}</b> · {running.title}
      </span>
      <span className="shrink-0 text-[13px] tabular-nums">
        {running.timeslot.time.replace(' - ', '–')}
      </span>
      <ChevronRight className="-mr-[2px] h-[16px] w-[16px] shrink-0" aria-hidden="true" />
    </Link>
  );
};
