'use client';

import { LevelPill } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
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
import { cn } from '@/utils/tailwindcss-override';
import { TextInput } from '@payloadcms/ui';
import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useState } from 'react';

interface GroupAtLevel {
  group: OverviewGroup;
  level: AccessLevel;
  note: string;
}

/** The name on the left, then one column per level. A phone shows the levels under the name. */
const COLUMNS = 'grid gap-x-4 gap-y-2 px-5 md:grid-cols-[12rem_repeat(3,minmax(0,1fr))]';

/** The highest level first, as the groups that hold it come first. */
const LEVELS = ACCESS_LEVELS.toReversed();

/** One cell per level with the groups that hold it. */
const LevelCells: React.FC<{ held: GroupAtLevel[]; adminRoute: string; locale: Locale }> = ({
  held,
  adminRoute,
  locale,
}) =>
  LEVELS.map((level) => {
    const atLevel = held.filter((candidate) => candidate.level === level);
    return (
      <div
        key={level}
        className={cn('flex flex-wrap content-start items-baseline gap-1.5', {
          'max-md:hidden': atLevel.length === 0,
        })}
      >
        <span className="w-20 text-xs text-(--theme-elevation-600) md:sr-only">
          {levelLabels[level][locale]}
        </span>
        {atLevel.length === 0 && (
          <span className="text-(--theme-elevation-400)" aria-label={texts.nobody[locale]}>
            –
          </span>
        )}
        {atLevel.map(({ group, note }) => (
          <AccessOverviewGroupLink
            key={group.id}
            group={group}
            adminRoute={adminRoute}
            note={note}
          />
        ))}
      </div>
    );
  });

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
    <div className="mt-8">
      <TextInput
        path="access-overview-search"
        placeholder={texts.search[locale]}
        value={term}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setTerm(event.target.value)}
      />
      <p className="mt-2 mb-0 text-xs text-(--theme-elevation-600)">{levelExplanation[locale]}</p>
      {found.length === 0 && <p className="mt-4">{texts.searchNothing[locale]}</p>}

      {[...new Set(found.map(({ area }) => area.section))].map((section) => (
        <section
          key={section}
          className="mt-6 overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm"
        >
          <div className={cn(COLUMNS, 'items-center bg-(--theme-elevation-50) py-3')}>
            <h2 className="m-0 text-lg font-semibold">{section}</h2>
            {LEVELS.map((level) => (
              <span key={level} className="max-md:hidden" aria-hidden>
                <LevelPill level={level} locale={locale} />
              </span>
            ))}
          </div>
          {found
            .filter(({ area }) => area.section === section)
            .map(({ area, entries }) => {
              const isOpen = needle !== '' || openAreas.has(area.key);
              return (
                <div
                  key={area.key}
                  className="border-0 border-t border-solid border-(--theme-elevation-150)"
                >
                  <div className={cn(COLUMNS, 'py-4 hover:bg-(--theme-elevation-50)')}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggle(area.key)}
                      className="flex cursor-pointer items-start gap-2 self-start border-0 bg-transparent p-0 text-left"
                    >
                      <ChevronRightIcon
                        className={cn('mt-0.5 size-4 shrink-0', { 'rotate-90': isOpen })}
                        aria-hidden
                      />
                      <span>
                        <span className="block font-semibold">{area.name}</span>
                        <span className="block text-xs text-(--theme-elevation-600)">
                          {area.entries.length}{' '}
                          {area.entries.length === 1 ? texts.entry[locale] : texts.entries[locale]}
                        </span>
                      </span>
                    </button>
                    <LevelCells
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
                          className={cn(
                            COLUMNS,
                            'border-0 border-t border-solid border-(--theme-elevation-150) py-3',
                          )}
                        >
                          <div className="pl-6">
                            <Link href={entry.href} className="underline-offset-2 hover:underline">
                              {entry.label}
                            </Link>
                            {entry.everyoneRights !== '' && (
                              <span className="block text-xs text-(--theme-elevation-600)">
                                {texts.everyone[locale]}: {entry.everyoneRights}
                              </span>
                            )}
                          </div>
                          <LevelCells
                            held={holdersOfEntry(entry, groups, locale)}
                            adminRoute={adminRoute}
                            locale={locale}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
        </section>
      ))}
    </div>
  );
};
