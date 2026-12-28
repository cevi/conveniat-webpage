'use client';

import {
  conceptText,
  formatHistoryDay,
  formatHistoryTime,
  formatShortDate,
} from '@/features/concepts/texts';
import type { ConceptHistoryStop } from '@/features/concepts/types';
import type { StopKind } from '@/features/concepts/utils/history-text';
import { kindOfStop, stopText } from '@/features/concepts/utils/history-text';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** With more points than this they would lie on each other, so they are drawn as lines. */
const DOTS_ON_PHONE = 22;
const DOTS_ON_DESKTOP = 70;

/** How far apart two days are written at least, in percent of the line. */
const DAY_GAP_ON_PHONE = 19;
const DAY_GAP_ON_DESKTOP = 7;

/** A square is the concept, a pink dot what readers wrote, a hollow one what they ticked. */
const MARK_CLASS_NAMES: Record<StopKind, string> = {
  text: 'rounded-[3px] border-[#4d9272] bg-[#cfe6d9]',
  reader: 'rounded-full border-[#cf6fa3] bg-[#f9dcea]',
  tick: 'rounded-full border-[#a08c96] bg-white',
};

interface DayLabel {
  index: number;
  text: string;
}

/** The days along the line; the last one always, and the others where there is room for them. */
const dayLabels = (stops: ConceptHistoryStop[], locale: Locale, gap: number): DayLabel[] => {
  const last = stops.length - 1;
  const step = 100 / Math.max(1, last);
  const days = stops.flatMap(({ at }, index) => {
    const isNew =
      index === 0 ||
      formatShortDate(stops[index - 1]?.at ?? '', locale) !== formatShortDate(at, locale);
    return isNew ? [{ index, text: formatHistoryDay(at, locale) }] : [];
  });
  const labels: DayLabel[] = [];
  for (const day of days) {
    const isFree = (day.index - (labels.at(-1)?.index ?? Number.NEGATIVE_INFINITY)) * step >= gap;
    const isBeforeEnd = (last - day.index) * step >= gap;
    if (isFree && isBeforeEnd) labels.push(day);
  }
  return [...labels, { index: last, text: formatHistoryDay(stops[last]?.at ?? '', locale) }];
};

/** The line with every point of the history. The slider over it goes from one to the next. */
export const HistoryTimeline: React.FC<{
  stops: ConceptHistoryStop[];
  index: number;
  locale: Locale;
  onChange: (index: number) => void;
}> = ({ stops, index, locale, onChange }) => {
  const last = stops.length - 1;
  const placeOf = (position: number): string => `${last === 0 ? 100 : (position / last) * 100}%`;
  const stop = stops[index];
  const onPhone = new Set(dayLabels(stops, locale, DAY_GAP_ON_PHONE).map((day) => day.index));
  return (
    <div className="px-[14px]">
      <div className="relative h-[44px] sm:h-[34px]">
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          autoFocus
          aria-label={conceptText('timeline', locale)}
          aria-valuetext={
            stop === undefined
              ? ''
              : `${formatHistoryTime(stop.at, locale)}, ${stopText(stop, locale)}`
          }
          onChange={(event) => onChange(Number(event.target.value))}
          // as wide as the line and half a thumb on either side, so the thumb stands on the points
          className="peer absolute inset-y-0 -left-[13px] z-1 m-0 h-full w-[calc(100%+26px)] cursor-pointer opacity-0 [&::-moz-range-thumb]:h-[26px] [&::-moz-range-thumb]:w-[26px] [&::-webkit-slider-thumb]:h-[26px] [&::-webkit-slider-thumb]:w-[26px]"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[#dbe3de]"
        />
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full bg-[#8fb8a2]"
          style={{ width: placeOf(index) }}
        />
        {stops.map(({ id, event }, position) => (
          <span
            key={id}
            aria-hidden="true"
            className={cn(
              'absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 border-[1.5px]',
              MARK_CLASS_NAMES[kindOfStop({ event })],
              last >= DOTS_ON_PHONE && 'max-sm:w-[3px] max-sm:rounded-none max-sm:border-x',
              last >= DOTS_ON_DESKTOP && 'w-[3px] rounded-none border-x',
            )}
            style={{ left: placeOf(position) }}
          />
        ))}
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[4px] border-white bg-[#23704a] shadow-[0_0_0_1.5px_#23704a,0_2px_6px_#0003] peer-focus-visible:shadow-[0_0_0_1.5px_#23704a,0_0_0_5px_#a9cdb9]"
          style={{ left: placeOf(index) }}
        />
      </div>
      <div aria-hidden="true" className="relative h-[18px] text-[12px] text-[#53655b]">
        {dayLabels(stops, locale, DAY_GAP_ON_DESKTOP).map((day) => (
          <span
            key={day.index}
            className={cn(
              'absolute whitespace-nowrap',
              // the last one ends with the line, as half of it would stand over the edge of a phone
              day.index === last ? '-right-[14px]' : '-translate-x-1/2',
              !onPhone.has(day.index) && 'max-sm:hidden',
            )}
            style={day.index === last ? undefined : { left: placeOf(day.index) }}
          >
            {day.text}
          </span>
        ))}
      </div>
    </div>
  );
};
