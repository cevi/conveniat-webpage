import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** A panel of flags: a bar with the title and the column headings, then a row per flag. */
export const FlagPanel: React.FC<{
  title: React.ReactNode;
  headings: string[];
  /** the columns, which the bar and the rows share */
  columns: string;
  children: React.ReactNode;
}> = ({ title, headings, columns, children }) => (
  <section className="mt-6 rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
    <div
      className={cn(
        'grid items-center gap-x-6 rounded-t-(--style-radius-m) border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3',
        columns,
      )}
    >
      <h2 className="m-0 flex items-center gap-1.5 text-lg font-semibold">{title}</h2>
      {headings.map((heading) => (
        <span key={heading} className="text-sm text-(--theme-elevation-600) max-md:hidden">
          {heading}
        </span>
      ))}
    </div>
    {children}
  </section>
);

/** One flag. On a phone the second cell moves below the first and the last. */
export const FlagRow: React.FC<{ columns: string; children: React.ReactNode }> = ({
  columns,
  children,
}) => (
  <div
    className={cn(
      'grid items-center gap-x-6 gap-y-1 border-0 border-b border-solid border-(--theme-elevation-100) px-5 py-3 last:border-b-0',
      columns,
    )}
  >
    {children}
  </div>
);
