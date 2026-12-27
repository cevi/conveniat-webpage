import type React from 'react';

/** What is known of one thing in the admin panel: a label on the left, its value on the right. */
export const FactsPanel: React.FC<{
  /** The bar on top: the name of the thing, and the main action on it. */
  header?: React.ReactNode;
  children: React.ReactNode;
}> = ({ header, children }) => (
  <section className="overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
    {header !== undefined && (
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
        {header}
      </div>
    )}
    <dl className="m-0 px-5 py-1">{children}</dl>
  </section>
);

/** One row of the panel. */
export const FactRow: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="grid gap-x-6 gap-y-1 border-0 border-b border-solid border-(--theme-elevation-100) py-3 last:border-b-0 sm:grid-cols-[10rem_1fr]">
    <dt className="text-(--theme-elevation-600)">{label}</dt>
    <dd className="m-0 min-w-0">{children}</dd>
  </div>
);
