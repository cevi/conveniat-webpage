import type { RegionSummary } from '@/features/hof-dashboard/api/region-overview';
import { formatDate, formatNumber, translate } from '@/features/hof-dashboard/texts';
import type { Locale } from '@/types/types';
import type React from 'react';

/** The smallest of 1, 2 or 5 times a power of ten that is at least half of `max`. */
const axisStep = (max: number): number => {
  const half = Math.max(1, max / 2);
  const power = 10 ** Math.floor(Math.log10(half));
  return ([1, 2, 5, 10].find((factor) => factor * power >= half) ?? 10) * power;
};

/**
 * The registrations week by week, as one line. Drawn in percent of its box, so it fits any
 * width; what it says is also in its label, and every point shows its number under the pointer.
 */
export const RegistrationChart: React.FC<{
  points: RegionSummary['points'];
  locale: Locale;
}> = ({ points, locale }) => {
  const first = points[0];
  const last = points.at(-1);
  if (first === undefined || last === undefined) return <></>;
  const step = axisStep(Math.max(...points.map(({ count }) => count)));
  const top = 2 * step;
  const x = (index: number): number => (index / (points.length - 1)) * 100;
  const y = (count: number): number => 100 - (count / top) * 100;

  return (
    <div
      role="img"
      aria-label={translate('registrationChartLabel', locale, {
        from: formatNumber(first.count, locale),
        fromDate: formatDate(first.date, locale),
        to: formatNumber(last.count, locale),
        toDate: formatDate(last.date, locale),
      })}
      className="text-xs text-green-700 tabular-nums"
    >
      <div className="relative mr-10 ml-10 h-40">
        {[0, step, top].map((tick) => (
          <div
            key={tick}
            className="border-line absolute inset-x-0 border-t"
            style={{ top: `${y(tick)}%` }}
          >
            <span className="absolute right-full mr-2 -translate-y-1/2">
              {formatNumber(tick, locale)}
            </span>
          </div>
        ))}
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <polyline
            points={points.map(({ count }, index) => `${x(index)},${y(count)}`).join(' ')}
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-conveniat-green"
          />
        </svg>
        <span
          className="bg-conveniat-green absolute h-2.5 w-2.5 -translate-1/2 rounded-full ring-2 ring-white"
          style={{ left: '100%', top: `${y(last.count)}%` }}
        />
        <span
          className="absolute left-full ml-2.5 -translate-y-1/2 text-sm font-semibold text-green-900"
          style={{ top: `${y(last.count)}%` }}
        >
          {formatNumber(last.count, locale)}
        </span>
        {points.map(({ date, count }, index) => (
          <div
            key={date}
            className="group absolute inset-y-0 -translate-x-1/2"
            style={{ left: `${x(index)}%`, width: `${100 / (points.length - 1)}%` }}
          >
            <span className="absolute inset-y-0 left-1/2 hidden border-l border-green-300 group-hover:block" />
            <span className="absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 rounded-md bg-green-900 px-2 py-1 whitespace-nowrap text-white group-hover:block">
              {formatDate(date, locale)}: {formatNumber(count, locale)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 mr-10 ml-10 flex justify-between">
        <span>{formatDate(first.date, locale)}</span>
        <span>{formatDate(last.date, locale)}</span>
      </div>
    </div>
  );
};
