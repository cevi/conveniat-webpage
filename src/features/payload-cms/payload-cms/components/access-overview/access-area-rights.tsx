'use client';

import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import { summariseArea } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  EntryRights,
  OverviewArea,
} from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import { describeShare } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import {
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { Collapsible, Pill, Table } from '@payloadcms/ui';
import Link from 'next/link';
import type { Column } from 'payload';
import type React from 'react';

/** The stronger the pill, the more the level opens: `light` is the darker of the two greys. */
const LEVEL_PILLS: Record<
  AccessLevel,
  NonNullable<React.ComponentProps<typeof Pill>['pillStyle']>
> = {
  view: 'light-gray',
  edit: 'light',
  manage: 'dark',
};

/** A level as a pill, with how much of an area it covers behind it. */
export const LevelPill: React.FC<{
  level: AccessLevel | undefined;
  note?: string;
  locale: Locale;
}> = ({ level, note = '', locale }) =>
  level === undefined ? (
    <span className="text-(--theme-elevation-500)">{texts.noAccess[locale]}</span>
  ) : (
    <Pill size="small" pillStyle={LEVEL_PILLS[level]}>
      {levelLabels[level][locale]}
      {note !== '' && ` · ${note}`}
    </Pill>
  );

/** One column of the table an area opens. */
export const toColumn = (
  accessor: string,
  heading: string,
  renderedCells: React.ReactNode[],
): Column => ({
  accessor,
  active: true,
  field: { name: accessor, type: 'text' },
  Heading: heading,
  renderedCells,
});

/** One area as a bar with what the subject may do in it, which opens the details. */
export const AreaCollapsible: React.FC<{
  title: React.ReactNode;
  summary: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, summary, children }) => (
  <Collapsible
    initCollapsed
    header={
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pr-2">
        <span className="font-semibold">{title}</span>
        <span className="flex flex-wrap items-center gap-1.5">{summary}</span>
      </span>
    }
  >
    {/* Payload's cells are at least 150px wide, which pushes the last one off a phone */}
    <div className="[&_td]:min-w-0! max-sm:[&_td]:px-1.5! [&_th]:min-w-0! max-sm:[&_th]:px-1.5!">
      {children}
    </div>
  </Collapsible>
);

/** One row of an area: an entry, and what the subject may do with it. */
export interface AreaRow {
  rights: EntryRights;
  ceiling: AccessLevel | undefined;
  /** Where the right comes from. */
  origin: React.ReactNode;
  /** The way to change it, if there is one. */
  action?: React.ReactNode;
}

/** One area of a subject: its levels, which open the exact rights on each entry. */
export const AccessAreaRights: React.FC<{
  area: OverviewArea;
  /** One per entry of the area, in their order. */
  rows: AreaRow[];
  originLabel: string;
  /** Lists the entries the subject does not reach as well. */
  showsUnreached?: boolean;
  /** What to show next to the area, such as the groups the rights come from. */
  reason?: React.ReactNode;
  locale: Locale;
}> = ({ area, rows, originLabel, showsUnreached = false, reason, locale }) => {
  const shares = summariseArea(
    rows.map((row) => row.rights.level),
    rows.map((row) => row.ceiling),
  );
  const labels = area.entries.map((entry) => entry.label);
  const shown = area.entries.flatMap((entry, position) => {
    const row = rows[position];
    if (row === undefined || (row.rights.level === undefined && !showsUnreached)) return [];
    return [{ entry, ...row }];
  });

  return (
    <AreaCollapsible
      title={`${area.section} · ${area.name}`}
      summary={
        <>
          {/* the header is one large button, so a link in it has to rise above that */}
          {reason !== undefined && (
            <span className="pointer-events-auto relative z-10">{reason}</span>
          )}
          {shares.length === 0 && <LevelPill level={undefined} locale={locale} />}
          {shares.map((share) => (
            <LevelPill
              key={share.level}
              level={share.level}
              note={describeShare(share, labels, locale)}
              locale={locale}
            />
          ))}
        </>
      }
    >
      <Table
        data={shown.map(({ entry }) => ({ id: entry.key }))}
        columns={[
          toColumn(
            'entry',
            texts.entry[locale],
            shown.map(({ entry }) => (
              <Link key={entry.key} href={entry.href}>
                {entry.label}
              </Link>
            )),
          ),
          toColumn(
            'access',
            texts.title[locale],
            shown.map(({ entry, rights }) => (
              <div key={entry.key} className="flex flex-col items-start gap-1">
                <LevelPill level={rights.level} locale={locale} />
                {rights.rights !== '' && (
                  <span className="text-xs text-(--theme-elevation-600)">
                    {rights.rights}
                    {rights.apiOnly && ` · ${texts.apiOnly[locale]}`}
                  </span>
                )}
              </div>
            )),
          ),
          toColumn(
            'origin',
            originLabel,
            shown.map(({ origin }) => origin),
          ),
          ...(shown.some(({ action }) => action !== undefined)
            ? [
                toColumn(
                  'action',
                  '',
                  shown.map(({ action }) => action),
                ),
              ]
            : []),
        ]}
      />
    </AreaCollapsible>
  );
};
