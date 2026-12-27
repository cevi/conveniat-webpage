'use client';

import type { OverviewGroup } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import { accessOverviewGroupHref } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_LEVELS,
  reachesLevel,
} from '@/features/payload-cms/payload-cms/utils/access-levels';
import type { OverviewArea } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import {
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type { ReactSelectOption } from '@payloadcms/ui';
import { ReactSelect } from '@payloadcms/ui';
import Link from 'next/link';
import type React from 'react';
import { useState } from 'react';

/**
 * Answers which group someone needs to do one thing. The groups that open the fewest entries
 * come first, because a person should get no more than the task needs.
 */
export const AccessOverviewFinder: React.FC<{
  areas: OverviewArea[];
  groups: OverviewGroup[];
  hitobitoUrl: string;
  adminRoute: string;
  locale: Locale;
}> = ({ areas, groups, hitobitoUrl, adminRoute, locale }) => {
  const [entryKey, setEntryKey] = useState<string>();
  const [level, setLevel] = useState<AccessLevel>('view');

  const listed = areas.filter((area) => !area.isInternal);
  const entries = listed.flatMap((area) => area.entries);
  const options = listed.flatMap((area) =>
    area.entries.map((entry) => ({
      value: entry.key,
      label: `${entry.label} (${area.section} · ${area.name})`,
    })),
  );
  const entry = entries.find((candidate) => candidate.key === entryKey);
  const selected = options.find((option) => option.value === entryKey);

  const matches = groups
    .filter((group) => reachesLevel(entry?.groups[group.id]?.level, level))
    .map((group) => ({
      group,
      opened: entries.filter((candidate) => candidate.groups[group.id]?.level !== undefined).length,
      onlySomeEntries: entry?.groups[group.id]?.onlySomeEntries === true,
    }))
    .toSorted((a, b) => a.opened - b.opened);

  const handleEntry = (option: ReactSelectOption | ReactSelectOption[] | null): void => {
    const picked = Array.isArray(option) ? option[0] : (option ?? undefined);
    setEntryKey(typeof picked?.value === 'string' ? picked.value : undefined);
  };

  return (
    <section className="rounded-sm border border-(--theme-elevation-150) bg-(--theme-elevation-50) p-4">
      <h2 className="m-0 text-base font-semibold">{texts.finderTitle[locale]}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="min-w-64 flex-1">
          <ReactSelect
            inputId="access-overview-entry"
            isClearable
            isSearchable
            noOptionsMessage={() => texts.finderNoEntry[locale]}
            onChange={handleEntry}
            options={options}
            placeholder={texts.finderPlaceholder[locale]}
            {...(selected === undefined ? {} : { value: selected })}
          />
        </div>
        <div className="flex overflow-hidden rounded-sm border border-(--theme-elevation-150)">
          {ACCESS_LEVELS.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-pressed={level === candidate}
              onClick={() => setLevel(candidate)}
              className={cn(
                'cursor-pointer border-0 bg-(--theme-elevation-0) px-3 py-2 text-sm text-(--theme-elevation-800)',
                {
                  'bg-(--theme-elevation-900) font-semibold text-(--theme-elevation-0)':
                    level === candidate,
                },
              )}
            >
              {levelLabels[candidate][locale]}
            </button>
          ))}
        </div>
      </div>

      {entry !== undefined && level === 'view' && entry.isOpenToRead && (
        <p className="mt-3 mb-0 text-sm">{texts.finderEveryone[locale]}</p>
      )}
      {entry !== undefined && !(level === 'view' && entry.isOpenToRead) && (
        <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0" aria-live="polite">
          {matches.length === 0 && <li className="text-sm">{texts.finderNoGroup[locale]}</li>}
          {matches.map(({ group, opened, onlySomeEntries }) => (
            <li
              key={group.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-sm border border-(--theme-elevation-150) bg-(--theme-elevation-0) px-3 py-2 text-sm"
            >
              <span>
                <Link
                  href={accessOverviewGroupHref(adminRoute, group.id)}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  {group.name}
                </Link>{' '}
                <span className="text-xs text-(--theme-elevation-600)">
                  {group.id}
                  {onlySomeEntries && ` · ${texts.onlySomeEntries[locale]}`}
                </span>
              </span>
              <span className="text-xs text-(--theme-elevation-600)">
                {texts.opensInTotal[locale]} {opened} {texts.of[locale]} {entries.length}{' '}
                {texts.ofEntries[locale]}
                {group.generalRights.length > 0 &&
                  `, ${texts.alsoOpens[locale]}: ${group.generalRights.join(', ')}`}
                {' · '}
                <a
                  href={`${hitobitoUrl}/groups/${group.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  {texts.openInCeviDatabase[locale]}
                </a>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
