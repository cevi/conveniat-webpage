import {
  loginDetailsOf,
  recordFailedLogin,
  recordSessionEvent,
} from '@/features/next-auth/login-audit/login-events';
import type { LoginOrigin } from '@/features/next-auth/login-audit/login-origin';
import { describeOrigin } from '@/features/next-auth/login-audit/login-origin';
import { getRolesOfGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { LoginDetails } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { returnsToAdminPanel } from '@/features/payload-cms/payload-cms/components/login-page/login-return-path';
import type { Locale } from '@/types/types';
import { Cookie, i18nConfig } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { JWT } from 'next-auth/jwt';
import { cookies, headers } from 'next/headers';
import { after } from 'next/server';
import { AsyncLocalStorage } from 'node:async_hooks';

const logger = createLogger('login-audit');

/**
 * Runs a task once the response is sent, so that nothing here slows a login down. Outside a
 * request, as in a script, it runs right away. Whatever it throws is logged.
 */
const afterResponse = (name: string, task: () => Promise<void>): void => {
  const guarded = (): Promise<void> =>
    task().catch((error: unknown) => {
      logger.error('Could not record a login event', { error, 'audit.task': name });
    });
  try {
    after(guarded);
  } catch {
    void guarded();
  }
};

/** The request this runs in, or nothing outside of one. */
const requestHeaders = async (): Promise<Headers | undefined> => {
  try {
    return await headers();
  } catch {
    return undefined;
  }
};

/**
 * The locale of the request, as `getLocaleFromCookies` reads it. That helper imports
 * `server-only`, and the Payload config, which the Payload CLI loads outside Next.js, imports this
 * module through its auth strategy.
 */
const localeOfRequest = async (): Promise<Locale> => {
  try {
    const cookieStore = await cookies();
    const value = cookieStore.get(Cookie.LOCALE_COOKIE)?.value;
    if (value !== undefined && i18nConfig.locales.includes(value)) return value as Locale;
  } catch {
    // outside a request
  }
  return i18nConfig.defaultLocale as Locale;
};

/**
 * Auth.js keeps where a login returns to in this cookie from the start of the login until its
 * callback; with HTTPS under the `__Secure-` prefix.
 */
const CALLBACK_URL_COOKIES = ['__Secure-authjs.callback-url', 'authjs.callback-url'];

/** Whether the login of this callback returns to the admin panel, as every login there does. */
const isAdminPanelLoginOfRequest = async (): Promise<boolean> => {
  try {
    const cookieStore = await cookies();
    const value = CALLBACK_URL_COOKIES.map((name) => cookieStore.get(name)?.value).find(
      (found) => found !== undefined,
    );
    if (value === undefined) return false;
    return returnsToAdminPanel(new URL(value, 'http://localhost').pathname);
  } catch {
    // outside a request, or a cookie that is no URL
    return false;
  }
};

const originOf = async (requestHeaderList: Headers | undefined): Promise<LoginOrigin> =>
  requestHeaderList === undefined
    ? { browser: 'other', os: 'other' }
    : describeOrigin(requestHeaderList);

type SessionOwner = Parameters<typeof recordSessionEvent>[1];

/** The owner of a session, read from its token once the response is sent. */
const ownerOf = (token: JWT): (() => SessionOwner) | undefined => {
  const { uuid, session_id: sessionId, name = '', group_ids: groupIds = [] } = token;
  if (uuid === undefined || sessionId === undefined) return undefined;
  return () => ({ userId: uuid, userName: name, roles: getRolesOfGroups(groupIds), sessionId });
};

/**
 * Records a login from the token the `jwt` callback is about to hand out, after the response, and
 * hands the token on, marked when the login returns to the admin panel. For somebody watched it
 * may tell them and the full admins, see `login-watch.ts`.
 */
export const auditLogin = async (token: JWT): Promise<JWT> => {
  const owner = ownerOf(token);
  if (owner === undefined) return token;
  const at = new Date();
  // read now: a server component may not read the request inside `after`
  const [requestHeaderList, locale, isAdminPanelLogin] = await Promise.all([
    requestHeaders(),
    localeOfRequest(),
    isAdminPanelLoginOfRequest(),
  ]);
  afterResponse('login', async () => {
    const origin = await originOf(requestHeaderList);
    // late, like the `jwt` callback: the Payload config imports this module through its auth
    // strategy
    const [{ recordLogin }, { getPayload }, { default: config }] = await Promise.all([
      import('@/features/next-auth/login-audit/login-watch'),
      import('payload'),
      import('@payload-config'),
    ]);
    await recordLogin(await getPayload({ config }), {
      ...owner(),
      groupIds: token.group_ids ?? [],
      isAdminPanelLogin,
      origin,
      at,
      locale,
    });
  });
  return isAdminPanelLogin ? { ...token, admin_panel_login: true } : token;
};

/** A request to the admin panel whose session the proxy checks. */
interface AdminPanelRequest {
  headers: Headers;
  locale: Locale;
}

const adminPanelRequest = new AsyncLocalStorage<AdminPanelRequest>();

/**
 * Whether a request to the admin panel is somebody using it, and not a fetch ahead of a navigation
 * that may never come.
 *
 * Next.js takes its router headers, `next-router-prefetch` among them, off the request before the
 * proxy runs and hides them from the route as well, so a prefetch of the router cannot be told from
 * a navigation of the router. What the browser sends can: a page load is `Sec-Fetch-Mode:
 * navigate`, or has no such header in a browser too old to send it; a fetch of the router counts
 * when it comes from a page of the admin panel, so a CMS link to `/admin` in view on another page
 * does not; and whatever the browser fetches ahead of time, as a page it prerenders while somebody
 * types its address, says so in `Sec-Purpose`, or in `Purpose` in older browsers.
 */
const isAdminPanelUse = (requestHeaderList: Headers): boolean => {
  const purposes = [requestHeaderList.get('sec-purpose'), requestHeaderList.get('purpose')];
  if (purposes.some((purpose) => purpose?.includes('prefetch') === true)) return false;
  const mode = requestHeaderList.get('sec-fetch-mode');
  if (mode === null || mode === 'navigate') return true;
  try {
    return returnsToAdminPanel(new URL(requestHeaderList.get('referer') ?? '').pathname);
  } catch {
    return false;
  }
};

/**
 * Runs the session check of the proxy, and for a request that opens the admin panel lets the `jwt`
 * callback see it, see `noteAdminPanelVisit`.
 */
export const checkSessionOfRequest = <T>(
  request: { pathname: string; headers: Headers; locale: string | undefined },
  check: () => Promise<T>,
): Promise<T> => {
  if (!returnsToAdminPanel(request.pathname) || !isAdminPanelUse(request.headers)) return check();
  const locale =
    request.locale !== undefined && i18nConfig.locales.includes(request.locale)
      ? (request.locale as Locale)
      : (i18nConfig.defaultLocale as Locale);
  return adminPanelRequest.run({ headers: request.headers, locale }, check);
};

/** Sessions whose visit of the admin panel this replica handed on; cleared as it grows. */
const visitedSessions = new Set<string>();

/**
 * Hands the first request of a session to the admin panel on to `recordAdminPanelVisit`, after the
 * response, when the session did not start with a login into the admin panel and its owner may
 * open it. Without this, somebody who logs in through the app could open the admin panel unseen.
 * Costs nothing on any other request, and on a later one of the same session a lookup in memory.
 */
export const noteAdminPanelVisit = (token: JWT): void => {
  const visit = adminPanelRequest.getStore();
  if (visit === undefined || token.admin_panel_login === true) return;
  const owner = ownerOf(token);
  const { session_id: sessionId, group_ids: groupIds = [] } = token;
  if (owner === undefined || sessionId === undefined || visitedSessions.has(sessionId)) return;
  if (visitedSessions.size >= 5000) visitedSessions.clear();
  visitedSessions.add(sessionId);
  const at = new Date();
  afterResponse('admin-panel-visit', async () => {
    const [{ mayOpenAdminPanel, recordAdminPanelVisit }, { getPayload }, { default: config }] =
      await Promise.all([
        import('@/features/next-auth/login-audit/login-watch'),
        import('payload'),
        import('@payload-config'),
      ]);
    if (!mayOpenAdminPanel(groupIds)) return;
    await recordAdminPanelVisit(await getPayload({ config }), {
      ...owner(),
      groupIds,
      origin: await describeOrigin(visit.headers),
      at,
      locale: visit.locale,
    });
  });
};

/** Records that a session ended: at a logout, or because it could not go on. */
export const auditSessionEnd = (
  action: 'logout' | 'session-ended',
  token: JWT,
  reason?: LoginDetails['reason'],
): void => {
  const owner = ownerOf(token);
  if (owner === undefined) return;
  const requestHeaderList = requestHeaders();
  afterResponse(action, async () => {
    const origin = await originOf(await requestHeaderList);
    await recordSessionEvent(
      action,
      owner(),
      {
        ...loginDetailsOf(origin),
        ...(reason === undefined ? {} : { reason }),
      },
      origin.ip,
    );
  });
};

/** What a callback learned of its own failure while Auth.js handled it. */
interface CallbackAttempt {
  failure?: string;
  oauthError?: string;
}

const callbackAttempt = new AsyncLocalStorage<CallbackAttempt>();

/**
 * Notes the error Auth.js hit, for the entry of a failed login. Auth.js hands its errors to its
 * logger only, and turns them into a redirect that names most of them `Configuration`.
 */
export const noteCallbackError = (failure: string, oauthError?: string): void => {
  const attempt = callbackAttempt.getStore();
  if (attempt === undefined || attempt.failure !== undefined) return;
  attempt.failure = failure;
  if (oauthError !== undefined) attempt.oauthError = oauthError;
};

const CALLBACK_PATH = '/api/auth/callback/';

/** The page Auth.js sends a failed login to, see `pages.error` in `next-auth-config.ts`. */
const ERROR_PAGE_PATH = '/login';

/**
 * Whether a callback ended on the error page, and with which error. A login that worked returns
 * to the page it started on, whose own address may hold an `error` parameter.
 */
const failureOf = (response: Response): string | undefined => {
  const location = response.headers.get('location');
  if (location === null) return undefined;
  try {
    const url = new URL(location, 'http://localhost');
    if (url.pathname !== ERROR_PAGE_PATH) return undefined;
    return url.searchParams.get('error') ?? undefined;
  } catch {
    return undefined;
  }
};

/**
 * Wraps the Auth.js handler of the login callback, so that a login that fails there gets an entry:
 * a code Cevi.DB refused, a profile it did not send, a state or PKCE check that failed, or Cevi.DB
 * sending an error back, as when somebody declines the login.
 */
export const withFailedLoginAudit =
  <R extends Request>(handler: (request: R) => Promise<Response>) =>
  async (request: R): Promise<Response> => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(CALLBACK_PATH)) return handler(request);

    const attempt: CallbackAttempt = {};
    const response = await callbackAttempt.run(attempt, () => handler(request));
    const redirectError = failureOf(response);
    if (redirectError === undefined) return response;

    const sentBack = url.searchParams.get('error') ?? undefined;
    const failure = sentBack === undefined ? (attempt.failure ?? redirectError) : 'aborted';
    const oauthError = sentBack ?? attempt.oauthError;
    const requestHeaderList = new Headers(request.headers);
    afterResponse('login-failed', async () => {
      await recordFailedLogin({
        origin: await describeOrigin(requestHeaderList),
        failure,
        oauthError,
      });
    });
    return response;
  };
