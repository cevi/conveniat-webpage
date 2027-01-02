'use client';

import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { Locale, StaticTranslationString } from '@/types/types';
import { useSelectedLayoutSegments } from 'next/navigation';
import type React from 'react';

/**
 * The title of a page that has no name of its own in the header, such as a page of the website:
 * the camp's name.
 */
export const DEFAULT_APP_TITLE = 'conveniat27';

/** The names by any segment the router may hand in, also one without a name. */
const appPageTitles: Record<string, StaticTranslationString> = APP_SCREEN_NAMES;

/** Pages one level further down that are called something else than their section. */
const appSubPageTitles: Record<string, Record<string, StaticTranslationString>> = {
  forum: {
    zentrale: { de: 'Zu tun', en: 'To do', fr: 'À faire' },
    // `topic/<id>/protocol`, the only page below a topic
    topic: { de: 'Protokoll', en: 'Protocol', fr: 'Protocole' },
    new: { de: 'Neuer Beitrag', en: 'New post', fr: 'Nouvelle publication' },
  },
  emergency: {
    practice: { de: 'Alarm üben', en: 'Practise the alarm', fr: 'S’exercer à l’alerte' },
  },
};

/**
 * The page's title in the header, decided from the route the header is rendered for. The server
 * and the browser read the same segments, so the prerendered header already names the page and
 * hydrates without a mismatch. The segments come from the route tree, not the URL, so the proxy's
 * rewrite of `/app/schedule` to `/de/design-mode-app/app/schedule` does not change them.
 *
 * Home is named in the CMS (App Landing Page, title); the live preview of that global shows the
 * draft's title, which the header receives for an editor only.
 */
export const PageTitle: React.FC<{
  locale: Locale;
  dashboardTitle: string;
  dashboardDraftTitle?: string | undefined;
}> = ({ locale, dashboardTitle, dashboardDraftTitle }) => {
  // below `[locale]/[design]`: the route group first, then `app` and the page
  const [group, app, page, subPage] = useSelectedLayoutSegments();
  if (group !== '(app-pages)' || app !== 'app' || page === undefined) return DEFAULT_APP_TITLE;

  if (page === 'dashboard' || page === 'dashboard-preview') {
    const title =
      page === 'dashboard-preview' ? (dashboardDraftTitle ?? dashboardTitle) : dashboardTitle;
    // empty while the build prerenders without a database, and in a draft that skips validation
    return title === '' ? DEFAULT_APP_TITLE : title;
  }

  const subPageTitle = subPage === undefined ? undefined : appSubPageTitles[page]?.[subPage];
  return (subPageTitle ?? appPageTitles[page])?.[locale] ?? DEFAULT_APP_TITLE;
};
