import { LoginMenuItem } from '@/components/menu/login-menu-item';
import { environmentVariables } from '@/config/environment-variables';
import { getAppFeatureFlagsCached } from '@/features/payload-cms/api/cached-globals';
import type { Locale, StaticTranslationString } from '@/types/types';
import { io } from 'next/cache';
import type React from 'react';

const forText: StaticTranslationString = { de: 'Für', en: 'For', fr: 'Pour' };

const chatsText: StaticTranslationString = { de: 'Chats', en: 'chats', fr: 'les chats' };

const forumText: StaticTranslationString = { de: 'Forum', en: 'the forum', fr: 'le forum' };

const materialText: StaticTranslationString = {
  de: 'Materialdepot',
  en: 'the material depot',
  fr: 'le dépôt de matériel',
};

/** British English writes a list without a comma before its "and". */
const listLocale: Record<Locale, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' };

/** The login in the menu of the app, which names the pages it opens that are switched on. */
export const LoginMenuEntry: React.FC<{ locale: Locale }> = async ({ locale }) => {
  // the flags are read at request time, see `AppFeatures`
  await io();
  const { forumEnabled } = await getAppFeatureFlagsCached();

  const pages = [
    chatsText,
    ...(forumEnabled === false ? [] : [forumText]),
    ...(environmentVariables.FEATURE_ENABLE_MATERIAL_MANAGEMENT ? [materialText] : []),
  ].map((text) => text[locale]);
  const list = new Intl.ListFormat(listLocale[locale], { type: 'conjunction' }).format(pages);

  return <LoginMenuItem locale={locale} description={`${forText[locale]} ${list}`} />;
};
