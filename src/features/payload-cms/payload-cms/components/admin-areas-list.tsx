'use client';

import type { Locale, StaticTranslationString } from '@/types/types';
import { Pill, TextInput } from '@payloadcms/ui';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useState } from 'react';

const searchLabel: StaticTranslationString = {
  de: 'Eintrag suchen',
  en: 'Search for an entry',
  fr: 'Rechercher une entrée',
};

const nothingFound: StaticTranslationString = {
  de: 'Kein Eintrag mit diesem Namen, auf den du Zugriff hast.',
  en: 'No entry with this name that you can access.',
  fr: 'Aucune entrée portant ce nom à laquelle tu as accès.',
};

const readOnlyLabel: StaticTranslationString = {
  de: 'Nur lesen',
  en: 'Read only',
  fr: 'Lecture seule',
};

/** One link of a group: a collection, a global or a custom view. */
export interface AdminAreaRow {
  key: string;
  href: string;
  label: string;
  readOnly: boolean;
  /** a page of the app, opened in a new tab like in the sidebar */
  external: boolean;
}

interface AdminAreaGroup {
  key: string;
  name: string;
  rows: AdminAreaRow[];
}

interface AdminArea {
  key: string;
  name: string;
  description: string;
  groups: AdminAreaGroup[];
}

/** Keeps the entries whose name contains the term, and all entries of a group named like it. */
const filterAreas = (areas: AdminArea[], term: string): AdminArea[] => {
  const needle = term.trim().toLowerCase();
  const matches = (text: string): boolean => text.toLowerCase().includes(needle);

  return areas
    .map((area) => ({
      ...area,
      groups: area.groups
        .map((group) =>
          matches(group.name)
            ? group
            : { ...group, rows: group.rows.filter((row) => matches(row.label)) },
        )
        .filter((group) => group.rows.length > 0),
    }))
    .filter((area) => area.groups.length > 0);
};

/** The areas of the admin panel with their links, and a search that narrows them down. */
export const AdminAreasList: React.FC<{ areas: AdminArea[]; locale: Locale }> = ({
  areas,
  locale,
}) => {
  const [term, setTerm] = useState('');
  const found = filterAreas(areas, term);

  return (
    // one panel per area, on the 12px gap of the dashboard grid, so they line up with the row above
    <div className="@container flex flex-col gap-[12px]">
      <TextInput
        path="admin-areas-search"
        placeholder={searchLabel[locale]}
        value={term}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setTerm(event.target.value)}
      />
      {found.length === 0 && (
        <p className="m-0" role="status">
          {nothingFound[locale]}
        </p>
      )}
      {found.map((area) => (
        <section
          key={area.key}
          className="overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm"
        >
          <div className="flex flex-wrap items-baseline gap-x-4 bg-(--theme-elevation-50) px-5 py-3">
            <h2 className="m-0 text-lg font-semibold">{area.name}</h2>
            <p className="m-0 text-(--theme-elevation-600)">{area.description}</p>
          </div>
          {area.groups.map((group) => (
            <div
              key={group.key}
              className="grid gap-x-4 gap-y-1 border-0 border-t border-solid border-(--theme-elevation-150) px-5 py-3 @min-[700px]:grid-cols-[180px_1fr]"
            >
              <h3 className="m-0 text-base leading-[26px] font-semibold">{group.name}</h3>
              <ul className="m-0 grid list-none gap-x-4 p-0 @min-[480px]:grid-cols-2 @min-[900px]:grid-cols-3">
                {group.rows.map((row) => (
                  // as tall as the pill, so a row with one keeps the rhythm of the rows without
                  <li key={row.key} className="flex min-h-[26px] items-center gap-2">
                    <Link
                      href={row.href}
                      className="no-underline underline-offset-2 hover:underline"
                      {...(row.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                      {row.label}
                    </Link>
                    {row.external && (
                      <ExternalLink
                        className="size-3.5 shrink-0 text-(--theme-elevation-500)"
                        aria-hidden="true"
                      />
                    )}
                    {row.readOnly && (
                      <Pill pillStyle="light-gray" size="small">
                        {readOnlyLabel[locale]}
                      </Pill>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
};
