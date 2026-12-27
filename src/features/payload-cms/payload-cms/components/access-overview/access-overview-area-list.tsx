'use client';

import type { OverviewGroup } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import { AccessOverviewGroupLink } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_LEVELS,
  summariseArea,
} from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  OverviewArea,
  OverviewEntry,
} from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import { describeShare } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import {
  levelExplanation,
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { TextInput } from '@payloadcms/ui';
import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { Fragment, useState } from 'react';

interface GroupAtLevel {
  group: OverviewGroup;
  level: AccessLevel;
  note: string;
}

/** The groups under the level they hold, the highest level first. */
const LevelRows: React.FC<{
  held: GroupAtLevel[];
  /** What every logged-in person may do, in words. */
  everyoneRights?: string;
  adminRoute: string;
  locale: Locale;
}> = ({ held, everyoneRights = '', adminRoute, locale }) => (
  <dl className="m-0 grid grid-cols-[5.5rem_1fr] items-baseline gap-x-2 gap-y-1.5">
    {ACCESS_LEVELS.toReversed().map((level) => {
      const atLevel = held.filter((candidate) => candidate.level === level);
      if (atLevel.length === 0) return;
      return (
        <Fragment key={level}>
          <dt className="text-xs text-(--theme-elevation-600)">{levelLabels[level][locale]}</dt>
          <dd className="m-0 flex flex-wrap gap-1.5">
            {atLevel.map(({ group, note }) => (
              <AccessOverviewGroupLink
                key={group.id}
                group={group}
                adminRoute={adminRoute}
                note={note}
              />
            ))}
          </dd>
        </Fragment>
      );
    })}
    {everyoneRights !== '' && (
      <dd className="col-span-2 m-0 text-xs text-(--theme-elevation-600)">
        {texts.everyone[locale]}: {everyoneRights}
      </dd>
    )}
    {held.length === 0 && everyoneRights === '' && (
      <dd className="col-span-2 m-0 text-xs text-(--theme-elevation-600)">
        {texts.nobody[locale]}
      </dd>
    )}
  </dl>
);

const holdersOfArea = (
  area: OverviewArea,
  groups: OverviewGroup[],
  locale: Locale,
): GroupAtLevel[] => {
  const labels = area.entries.map((entry) => entry.label);
  const ceilings = area.entries.map((entry) => entry.ceiling);
  return groups.flatMap((group) =>
    summariseArea(
      area.entries.map((entry) => entry.groups[group.id]?.level),
      ceilings,
    ).map((share) => ({ group, level: share.level, note: describeShare(share, labels, locale) })),
  );
};

const holdersOfEntry = (
  entry: OverviewEntry,
  groups: OverviewGroup[],
  locale: Locale,
): GroupAtLevel[] =>
  groups.flatMap((group) => {
    const rights = entry.groups[group.id];
    if (rights?.level === undefined) return [];
    const note = rights.onlySomeEntries ? texts.onlySomeEntries[locale] : '';
    return [{ group, level: rights.level, note }];
  });

/** Every area with the groups that reach it; an area opens to its single entries. */
export const AccessOverviewAreaList: React.FC<{
  areas: OverviewArea[];
  groups: OverviewGroup[];
  adminRoute: string;
  locale: Locale;
}> = ({ areas, groups, adminRoute, locale }) => {
  const [term, setTerm] = useState('');
  const [openAreas, setOpenAreas] = useState<ReadonlySet<string>>(new Set());

  const needle = term.trim().toLowerCase();
  const matches = (text: string): boolean => text.toLowerCase().includes(needle);
  const found = areas.flatMap((area) => {
    const entries = area.entries.filter((entry) => matches(entry.label));
    if (matches(`${area.section} · ${area.name}`)) return [{ area, entries: area.entries }];
    return entries.length === 0 ? [] : [{ area, entries }];
  });

  const toggle = (key: string): void =>
    setOpenAreas((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <div className="mt-6">
      <TextInput
        path="access-overview-search"
        placeholder={texts.search[locale]}
        value={term}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setTerm(event.target.value)}
      />
      <p className="mt-2 mb-0 text-xs text-(--theme-elevation-600)">{levelExplanation[locale]}</p>
      {found.length === 0 && <p className="mt-4">{texts.searchNothing[locale]}</p>}

      {[...new Set(found.map(({ area }) => area.section))].map((section) => (
        <Fragment key={section}>
          <h2 className="mt-7 mb-2 text-base font-semibold">{section}</h2>
          <div className="rounded-(--style-radius-m) border border-solid border-(--theme-elevation-200)">
            {found
              .filter(({ area }) => area.section === section)
              .map(({ area, entries }) => {
                const isOpen = needle !== '' || openAreas.has(area.key);
                return (
                  <section
                    key={area.key}
                    className="border-0 border-b border-solid border-(--theme-elevation-150) last:border-b-0"
                  >
                    <div className="grid gap-x-6 gap-y-2 px-4 py-3 hover:bg-(--theme-elevation-50) md:grid-cols-[16rem_1fr]">
                      <div>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggle(area.key)}
                          className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left font-semibold"
                        >
                          <ChevronRightIcon
                            className={isOpen ? 'size-4 shrink-0 rotate-90' : 'size-4 shrink-0'}
                            aria-hidden
                          />
                          {area.name}
                        </button>
                        <span className="ml-6 text-xs text-(--theme-elevation-600)">
                          {area.entries.length}{' '}
                          {area.entries.length === 1 ? texts.entry[locale] : texts.entries[locale]}
                        </span>
                      </div>
                      <LevelRows
                        held={holdersOfArea(area, groups, locale)}
                        adminRoute={adminRoute}
                        locale={locale}
                      />
                    </div>
                    {isOpen && (
                      <ul className="m-0 list-none bg-(--theme-elevation-50) p-0">
                        {entries.map((entry) => (
                          <li
                            key={entry.key}
                            className="grid gap-x-6 gap-y-2 border-0 border-t border-solid border-(--theme-elevation-150) px-4 py-2 md:grid-cols-[16rem_1fr]"
                          >
                            <Link
                              href={entry.href}
                              className="pl-6 text-sm underline-offset-2 hover:underline"
                            >
                              {entry.label}
                            </Link>
                            <LevelRows
                              held={holdersOfEntry(entry, groups, locale)}
                              everyoneRights={entry.everyoneRights}
                              adminRoute={adminRoute}
                              locale={locale}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
          </div>
        </Fragment>
      ))}
    </div>
  );
};
