import {
  loginDetailsOf,
  recordFailedLogin,
  recordSessionEvent,
} from '@/features/next-auth/login-audit/login-events';
import type { LoginOrigin } from '@/features/next-auth/login-audit/login-origin';
import { describeOrigin } from '@/features/next-auth/login-audit/login-origin';
import { getRolesOfGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { LoginDetails } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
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
 * hands the token on. A login that opened admin mode is watched: it may tell the person and the
 * full admins, see `login-watch.ts`.
 */
export const auditLogin = (token: JWT): JWT => {
  const owner = ownerOf(token);
  if (owner === undefined) return token;
  const at = new Date();
  const adminSessionId = token.admin_session_id;
  // read now: a server component may not read the request inside `after`
  const request = Promise.all([requestHeaders(), localeOfRequest()]);
  afterResponse('login', async () => {
    const [requestHeaderList, locale] = await request;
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
      isAdminPanelLogin: adminSessionId !== undefined,
      origin,
      at,
      locale,
    });
  });
  if (adminSessionId !== undefined) {
    afterResponse('admin-mode-started', async () => {
      const [requestHeaderList] = await request;
      await recordAdminModeStart(adminSessionId, owner(), await originOf(requestHeaderList));
    });
  }
  return token;
};

/** The entry of a started admin mode, and the country it started in, see `admin-sessions.ts`. */
const recordAdminModeStart = async (
  adminSessionId: string,
  owner: SessionOwner,
  origin: LoginOrigin,
): Promise<void> => {
  const [{ recordAdminModeEvent }, { noteAdminSessionCountry }] = await Promise.all([
    import('@/features/next-auth/admin-mode/admin-mode-events'),
    import('@/features/next-auth/admin-mode/admin-sessions'),
  ]);
  await recordAdminModeEvent(
    'admin-mode-started',
    {
      userId: owner.userId,
      userName: owner.userName,
      appSessionId: owner.sessionId,
      roles: owner.roles,
    },
    {},
  );
  if (origin.country !== undefined) await noteAdminSessionCountry(adminSessionId, origin.country);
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
