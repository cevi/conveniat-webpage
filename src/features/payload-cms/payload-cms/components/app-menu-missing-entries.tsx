'use client';

import { APP_MENU_ENTRY_IDS, APP_MENU_ENTRY_LABELS } from '@/features/payload-cms/app-menu';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { StaticTranslationString } from '@/types/types';
import { Banner, useFormFields, useTranslation } from '@payloadcms/ui';
import type React from 'react';

const ENTRY_PATH = /^groups\.\d+\.entries\.\d+\.entry$/;

const missingLabel: StaticTranslationString = {
  de: 'In keiner Gruppe und darum nicht im Menü:',
  en: 'In no group and therefore not in the menu:',
  fr: 'Dans aucun groupe et donc absent du menu :',
};

/**
 * Names the built-in entries that stand in no group, so nobody misses one that was removed or one
 * a new release brought. Without any group the app shows its default menu, which has them all.
 */
export const AppMenuMissingEntries: React.FC = () => {
  const locale = resolveAdminLocale(useTranslation().i18n.language);
  // a string, so the form re-renders this only when an entry changes
  const shown = useFormFields(([fields]) =>
    Object.entries(fields)
      .filter(([path]) => ENTRY_PATH.test(path))
      .map(([, field]) => String(field.value))
      .join(','),
  );
  const hasGroups = useFormFields(([fields]) => (fields['groups']?.rows ?? []).length > 0);

  const shownIds = new Set(shown.split(','));
  const missing = APP_MENU_ENTRY_IDS.filter((id) => !shownIds.has(id));
  if (!hasGroups || missing.length === 0) return <></>;

  return (
    <div className="field-type mb-8">
      <Banner type="info" className="m-0">
        {`${missingLabel[locale]} ${missing.map((id) => APP_MENU_ENTRY_LABELS[id][locale]).join(', ')}`}
      </Banner>
    </div>
  );
};
