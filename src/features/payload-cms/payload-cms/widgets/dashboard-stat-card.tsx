import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

export interface DashboardStat {
  value: number;
  /** Names the figure. Needed as soon as a card shows more than one. */
  label?: string;
  /** Draws the figure in the error colour, for a count that should be zero. */
  isAlert?: boolean;
}

interface DashboardStatCardProperties {
  title: string;
  stats: DashboardStat[];
  /** Tints the title bar, for something that needs attention now. */
  isAlert?: boolean;
  footer?: React.ReactNode;
}

const StatValue: React.FC<{ stat: DashboardStat; className: string }> = ({ stat, className }) => (
  <span
    className={cn('font-bold tabular-nums', className, {
      'text-(--theme-error-600)': stat.isAlert,
    })}
  >
    {stat.value}
  </span>
);

/**
 * A figure on the admin dashboard. Every statistics widget renders through it, so the cards in a
 * row share one anatomy and one height. One figure stands large next to its link; several are a
 * list, each with its label.
 */
export const DashboardStatCard: React.FC<DashboardStatCardProperties> = ({
  title,
  stats,
  isAlert = false,
  footer,
}) => (
  // Payload stretches a widget to the height of its row, so the panel claims that height itself.
  <section
    className={cn(
      'flex h-full flex-col overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm',
      { 'border-(--theme-error-300)': isAlert },
    )}
  >
    <h2
      className={cn(
        'm-0 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-2.5 text-base font-semibold',
        { 'border-(--theme-error-300) bg-(--theme-error-100)': isAlert },
      )}
    >
      {title}
    </h2>
    <div className="@container flex grow flex-wrap content-start items-baseline justify-between gap-x-4 gap-y-2 px-5 py-3">
      {stats.length > 1 ? (
        <ul className="m-0 grid w-full list-none grid-cols-1 gap-x-8 gap-y-1 p-0 @min-[480px]:grid-cols-2 @min-[900px]:grid-cols-4">
          {stats.map((stat, index) => (
            <li
              key={stat.label ?? index}
              className="flex items-baseline justify-between gap-3 @min-[900px]:justify-start"
            >
              <span className="text-(--theme-elevation-600)">{stat.label}</span>
              <StatValue stat={stat} className="text-base" />
            </li>
          ))}
        </ul>
      ) : (
        stats.map((stat, index) => (
          <StatValue key={index} stat={stat} className="text-4xl leading-none" />
        ))
      )}
      {footer}
    </div>
  </section>
);
