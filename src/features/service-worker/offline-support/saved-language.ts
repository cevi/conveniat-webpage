import { CACHE_NAMES, PAYLOAD_LANGUAGE_FLAG } from '@/features/service-worker/constants';
import type { FetchedPage } from '@/features/service-worker/offline-support/prefetch';
import {
  isDownloadRunning,
  isOfflineSupportEnabled,
  replaceSavedPages,
} from '@/features/service-worker/offline-support/prefetch';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';

/** The language a page is written in, from its `<html>` tag. */
const localeOfHtml = (html: string): string | undefined =>
  /<html[^>]*\slang="([^"]*)"/.exec(html)?.[1];

/** Reads a saved page only as far as its `<html>` tag: all of them together are megabytes. */
export const localeOfSavedPage = async (page: Response): Promise<string | undefined> => {
  const reader = page.body?.getReader();
  if (reader === undefined) return undefined;
  const decoder = new TextDecoder();
  let head = '';
  while (!/<html[^>]*>/.test(head)) {
    const { done, value } = await reader.read();
    if (done) break;
    head += decoder.decode(value, { stream: true });
  }
  // not awaited: on a cloned body it settles only once the other copy is cancelled too
  void reader.cancel();
  return localeOfHtml(head);
};

/**
 * The language every saved RSC payload was brought into last. A payload of a link does not name
 * its language, and the page it belongs to can be in another one, or not be saved at all.
 */
const languageOfPayloads = async (): Promise<string | undefined> => {
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  const flag = await status.match(PAYLOAD_LANGUAGE_FLAG);
  return flag?.text();
};

const noteLanguageOfPayloads = async (locale: Locale): Promise<void> => {
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  await status.put(PAYLOAD_LANGUAGE_FLAG, new Response(locale));
};

/**
 * The paths of the saved screens of the app that are in another language than `locale`, or whose
 * RSC payload may be. Only those: their address names no language, while every other page keeps
 * the one of its address.
 *
 * With a finished download it also names the homepage in that language when it is missing, as the
 * download keeps the one of the reader.
 */
const pagesToReplace = async (locale: Locale): Promise<string[]> => {
  const pages = await caches.open(CACHE_NAMES.PAGES);
  const outdated = new Set<string>();
  for (const key of await pages.keys()) {
    const { pathname, search } = new URL(key.url);
    if (!pathname.startsWith('/app/')) continue;
    const saved = await pages.match(key, { ignoreVary: true });
    const savedLocale = saved && (await localeOfSavedPage(saved));
    if (savedLocale !== undefined && savedLocale !== locale) outdated.add(pathname + search);
  }

  if ((await languageOfPayloads()) !== locale) {
    const payloads = await caches.open(CACHE_NAMES.RSC);
    for (const key of await payloads.keys()) {
      const { pathname } = new URL(key.url);
      if (pathname.startsWith('/app/')) outdated.add(pathname);
    }
  }

  const home = `/${locale}`;
  if (
    locale !== i18nConfig.defaultLocale &&
    (await isOfflineSupportEnabled()) &&
    (await pages.match(home)) === undefined
  ) {
    outdated.add(home);
  }
  return [...outdated];
};

/** The language the reader chose, as the last page that started reported it. */
let chosenLocale: Locale | undefined;
let running: Promise<void> | undefined;

const replaceUntilInChosenLocale = async (): Promise<void> => {
  // the download writes the same pages; whoever started it asks again once it is done
  while (chosenLocale !== undefined && !isDownloadRunning()) {
    const locale = chosenLocale;
    const pages = await pagesToReplace(locale);
    let isDone = true;
    if (pages.length > 0) {
      console.log(`[SW] Fetching ${pages.length} saved pages again in "${locale}"`);
      // the server picks the language from the cookie, which another switch may have changed
      const isInLocale = (page: FetchedPage): boolean =>
        chosenLocale === locale && localeOfHtml(page.html) === locale;
      isDone = await replaceSavedPages(pages, isInLocale);
    }
    if (isDone) await noteLanguageOfPayloads(locale);
    // a failure waits for the next start, a switch meanwhile does not
    if (chosenLocale === locale) return;
  }
};

/**
 * Brings the pages saved on this phone into the language the reader chose. Asked at every start,
 * so it also finishes what an earlier start could not. Screens that were never opened or
 * downloaded are not fetched, and neither are the tiles of the map.
 *
 * @param locale the language chosen, or undefined to go on with the one reported last
 */
export const keepSavedPagesInLanguage = (locale?: Locale): Promise<void> => {
  chosenLocale = locale ?? chosenLocale;
  running ??= replaceUntilInChosenLocale()
    .catch((error: unknown) => console.warn('[SW] Could not translate the saved pages', error))
    .finally(() => {
      running = undefined;
    });
  return running;
};
