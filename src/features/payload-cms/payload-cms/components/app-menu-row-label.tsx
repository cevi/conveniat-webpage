'use client';

import type { AppMenuEntry, AppMenuEntryId, AppMenuGroup } from '@/features/payload-cms/app-menu';
import { APP_MENU_ENTRY_LABELS, APP_MENU_HEADINGS } from '@/features/payload-cms/app-menu';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { StaticTranslationString } from '@/types/types';
import { Pill, useRowLabel, useTranslation } from '@payloadcms/ui';
import type React from 'react';

const noHeading: StaticTranslationString = {
  de: 'Ohne Überschrift',
  en: 'Without a heading',
  fr: 'Sans titre',
};
const newGroup: StaticTranslationString = {
  de: 'Neue Gruppe',
  en: 'New group',
  fr: 'Nouveau groupe',
};
const newEntry: StaticTranslationString = {
  de: 'Neuer Eintrag',
  en: 'New entry',
  fr: 'Nouvelle entrée',
};
const link: StaticTranslationString = { de: 'Link', en: 'Link', fr: 'Lien' };

const isFilled = (text: string | null | undefined): text is string =>
  typeof text === 'string' && text.trim() !== '';

/** Names a group of the app menu after its heading. */
export const GroupRowLabel: React.FC = () => {
  const { data } = useRowLabel<Partial<AppMenuGroup>>();
  const locale = resolveAdminLocale(useTranslation().i18n.language);

  if (data.heading === 'none') return <span>{noHeading[locale]}</span>;
  if (data.heading === undefined || data.heading === 'custom')
    return <span>{isFilled(data.title) ? data.title : newGroup[locale]}</span>;
  return <span>{APP_MENU_HEADINGS[data.heading][locale]}</span>;
};

/** Names an entry of the app menu as the menu shows it. */
export const EntryRowLabel: React.FC = () => {
  const { data } = useRowLabel<Partial<AppMenuEntry>>();
  const locale = resolveAdminLocale(useTranslation().i18n.language);

  const isLink = data.entry === 'link';
  // a new row has no entry yet, and the form hands a cleared select over as null
  const builtIn: StaticTranslationString | undefined =
    typeof data.entry === 'string' && !isLink
      ? APP_MENU_ENTRY_LABELS[data.entry as AppMenuEntryId]
      : undefined;

  return (
    <span className="flex items-center gap-2">
      <span>{isFilled(data.label) ? data.label : (builtIn ?? newEntry)[locale]}</span>
      {isLink && (
        <Pill pillStyle="light-gray" size="small">
          {link[locale]}
        </Pill>
      )}
    </span>
  );
};
