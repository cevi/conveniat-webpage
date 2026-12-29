import { CACHE_NAMES } from '@/features/service-worker/constants';
import {
  knownServerBuild,
  servedPage,
} from '@/features/service-worker/offline-support/build-skew-reporting';
import { Cookie } from '@/types/types';

declare const self: ServiceWorkerGlobalScope;

/** The document the installed app opens; it holds nothing personal and picks its own language. */
const ENTRYPOINT = '/entrypoint';
/** The page a start leads to, see `EntrypointFastPath`. */
const DASHBOARD = '/app/dashboard';

/**
 * Key in the `OFFLINE_STATUS` cache that is present while the saved dashboard may have been
 * rendered for somebody else. Kept in the cache, since the browser stops the worker while the
 * login is at Cevi.DB. Absolute for the reason given at `OFFLINE_ENABLED_FLAG`.
 */
const OTHER_USER_FLAG = '/saved-start-of-other-user';

/** Whether a page load is a step of an app start: the entrypoint, then the dashboard. */
export const isStartDocument = (url: URL): boolean =>
  url.origin === self.location.origin &&
  (url.pathname === ENTRYPOINT || url.pathname === DASHBOARD);

/** Records that somebody logs in or out: the menu in the saved dashboard is not theirs. */
export async function distrustSavedStart(): Promise<void> {
  try {
    const cache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    await cache.put(OTHER_USER_FLAG, new Response(''));
  } catch (error) {
    // a full storage must not keep a logout from finishing
    console.warn('[SW] Could not mark the saved dashboard as outdated', error);
  }
}

/** Records that the dashboard was saved again for whoever is logged in now. */
export async function trustSavedStart(url: URL): Promise<void> {
  if (url.pathname !== DASHBOARD) return;
  const cache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  await cache.delete(OTHER_USER_FLAG);
}

/** The language the reader chose, or undefined in a browser whose worker cannot read cookies. */
async function chosenLocale(): Promise<string | undefined> {
  try {
    // typed as always present, but missing in older Safari and Firefox: the call then throws
    const cookie = await self.cookieStore.get(Cookie.LOCALE_COOKIE);
    return cookie?.value;
  } catch {
    return undefined;
  }
}

const attributeOf = (tag: string, name: string): string | undefined =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/**
 * The saved copy of a start document, if it can be shown without asking the network first.
 *
 * It can when the network would most likely answer with the same page: the copy is of the build
 * the server runs, and the dashboard, whose address names neither, is in the app's design, in the
 * language of the reader, and rendered for whoever is logged in. A reload asks for the server's
 * page, so it never gets the saved one.
 */
export async function savedStartFor(request: Request, url: URL): Promise<Response | undefined> {
  if (!isStartDocument(url) || request.cache !== 'default') return undefined;
  try {
    // read before the copy: the network's answer replaces the copy first and lifts the flag then,
    // so in the other order the previous user's copy could pass
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    const isOfOtherUser = (await status.match(OTHER_USER_FLAG)) !== undefined;
    const pages = await caches.open(CACHE_NAMES.PAGES);
    const saved = await pages.match(url.toString(), { ignoreVary: true, ignoreSearch: true });
    if (saved === undefined) return undefined;

    const html = await saved.clone().text();
    const tag = /<html[^>]*>/.exec(html)?.[0] ?? '';
    const build = attributeOf(tag, 'data-dpl-id');
    if (build === undefined || build !== knownServerBuild()) return undefined;
    if (url.pathname === ENTRYPOINT) return saved;

    if (isOfOtherUser || attributeOf(tag, 'data-app') === undefined) return undefined;
    if (attributeOf(tag, 'lang') !== (await chosenLocale())) return undefined;
    return saved;
  } catch (error) {
    console.warn(`[SW] Could not read the saved copy of ${url.pathname}`, error);
    return undefined;
  }
}

/** Dashboards shown from their saved copy whose first session request is still to come. */
const startedFromSaved = new Set<string>();

/**
 * Notes a dashboard shown from its saved copy, so its first session request is answered from the
 * cache as well: the greeting and the tiles wait for the session.
 *
 * @param clientId the page the navigation creates, empty in WebKit
 */
export async function noteSavedStart(clientId: string, url: URL): Promise<void> {
  if (url.pathname !== DASHBOARD) return;
  if (clientId !== '') {
    startedFromSaved.add(clientId);
    return;
  }
  const page = await servedPage(clientId, url.pathname);
  if (page !== undefined) startedFromSaved.add(page.id);
}

/**
 * Whether a session request may be answered from the cache at once. Only the first one of a
 * dashboard shown from its saved copy: later ones, like an update of the groups, want the
 * server's answer, and so does `no-store`, the check of `useOnboardingRecheck` that corrects
 * what the cached session got wrong.
 */
export const mayUseSavedSession = (request: Request, clientId: string): boolean =>
  request.method === 'GET' && request.cache !== 'no-store' && startedFromSaved.delete(clientId);
