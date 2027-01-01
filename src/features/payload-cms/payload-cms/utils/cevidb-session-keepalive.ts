import { rememberCeviDatabaseSessionStatus } from '@/features/payload-cms/payload-cms/utils/cevidb-session-status';
import { HITOBITO_CONFIG } from '@/lib/hitobito';
import { HitobitoClient } from '@/lib/hitobito/client';
import { SessionExpiredError } from '@/lib/hitobito/errors';
import type { Payload } from 'payload';
import { Agent, Dispatcher1Wrapper } from 'undici';

/** Remembers that the expiry has been reported, so it is reported once and not every run. */
const EXPIRED_FLAG_KEY = 'hitobito:session-expired-reported';
const EXPIRED_FLAG_TTL_SECONDS = 24 * 60 * 60;

/**
 * Set while Cevi.DB has answered recently, whatever the answer was. Shorter than the ten minutes
 * between two requests, so that the run of the tenth minute finds it gone.
 */
const ANSWERED_KEY = 'hitobito:session-keepalive-answered';
const ANSWERED_TTL_SECONDS = 9 * 60;

/** Counts the attempts since Cevi.DB last answered. In Redis, so a restart does not reset it. */
const FAILURES_KEY = 'hitobito:session-keepalive-failures';

/** With one attempt a minute, the fifth fails about 15 minutes after the last answer. */
const FAILURES_UNTIL_WARNING = 5;

/**
 * Lets Cevi.DB take the 20 seconds `HitobitoClient` allows a request; the global agent gives up
 * after five. Connecting gets a little less, so that it fails with its own error code before the
 * client aborts: an `AbortError` then always means that Cevi.DB was reached and did not answer.
 *
 * The wrapper is needed because the `fetch` built into Node speaks the dispatcher API of undici 7.
 */
const patientDispatcher = new Dispatcher1Wrapper(
  new Agent({
    headersTimeout: 20_000,
    bodyTimeout: 20_000,
    connect: { timeout: 18_000 },
    pipelining: 0,
  }),
);

/** What the keep-alive needs of Redis. */
interface FlagStore {
  set: (key: string, value: string, mode: 'EX', seconds: number, nx: 'NX') => Promise<unknown>;
  setex: (key: string, seconds: number, value: string) => Promise<unknown>;
  del: (key: string) => Promise<number>;
  exists: (key: string) => Promise<number>;
  get: (key: string) => Promise<string | null>;
  incr: (key: string) => Promise<number>;
}

/** What one keep-alive run found. */
export type CeviDatabaseSessionState = 'alive' | 'expired' | 'no-cookie' | 'unreachable';

/**
 * Whether the session needs no request yet, because Cevi.DB answered the last one within the
 * past ten minutes. Without Redis the answer is no: one request a minute does no harm.
 */
export const wasCeviDatabaseSessionUsedRecently = async (
  flags: Pick<FlagStore, 'exists'>,
): Promise<boolean> =>
  flags
    .exists(ANSWERED_KEY)
    .then((found) => found > 0)
    .catch(() => false);

/**
 * Notes that Cevi.DB answered, which ends an outage and holds the next request back. If Redis
 * fails here, the next run asks again a minute later.
 */
const rememberCeviDatabaseAnswer = async (
  flags: Pick<FlagStore, 'setex' | 'del'>,
): Promise<void> => {
  await Promise.allSettled([
    flags.setex(ANSWERED_KEY, ANSWERED_TTL_SECONDS, '1'),
    flags.del(FAILURES_KEY),
  ]);
};

/** `fetch failed` says nothing; the undici or system error code sits on one of its causes. */
const errorCodeOf = (error: unknown): string => {
  if (!(error instanceof Error)) return 'unknown';
  const { code } = error as { code?: unknown };
  if (typeof code === 'string') return code;
  return error.cause instanceof Error ? errorCodeOf(error.cause) : error.name;
};

/**
 * Counts and logs an attempt that got no usable answer. Of one outage, the first attempt and the
 * one that puts the session at risk are visible in production, the rest is debug.
 */
const reportUnreachable = async (
  payload: Payload,
  flags: FlagStore,
  reason: Record<string, unknown>,
): Promise<void> => {
  const failures = await flags.incr(FAILURES_KEY).catch(() => 0);
  const fields = { ...reason, 'hitobito.failed_attempts': failures };
  if (failures === FAILURES_UNTIL_WARNING) {
    payload.logger.warn(
      fields,
      'The Cevi.DB session is at risk: the keep-alive keeps failing, and Cevi.DB ends a session after 30 minutes without a request.',
    );
  } else if (failures === 1) {
    payload.logger.info(fields, 'Cevi.DB session keep-alive failed, trying again every minute');
  } else {
    payload.logger.debug(fields, 'Cevi.DB session keep-alive failed again');
  }
};

type Ping = (browserCookie: string) => Promise<{ response: { ok: boolean; status: number } }>;

const requestStartPage: Ping = (browserCookie) =>
  new HitobitoClient({ ...HITOBITO_CONFIG, browserCookie }).frontendRequest('GET', '/', {
    dispatcher: patientDispatcher,
  });

/** Requests one page with the session, and logs what an operator has to know of the outcome. */
const requestWithSession = async (
  payload: Payload,
  flags: FlagStore,
  browserCookie: string,
  ping: Ping,
): Promise<Exclude<CeviDatabaseSessionState, 'no-cookie'>> => {
  try {
    const { response } = await ping(browserCookie);
    // An error page from Cevi.DB or the proxy in front of it arrives as a normal response.
    // It shows neither that the session works nor that it is gone.
    if (!response.ok) {
      await reportUnreachable(payload, flags, { 'http.response.status_code': response.status });
      return 'unreachable';
    }
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) {
      // Cevi.DB being down says nothing about the session, and the next run asks again.
      await reportUnreachable(payload, flags, { 'error.code': errorCodeOf(error) });
      return 'unreachable';
    }

    // The flag only keeps the warning from repeating. Without Redis the warning repeats,
    // which is better than an operator never learning that the cookie has to be replaced.
    const isNews = await flags
      .set(EXPIRED_FLAG_KEY, '1', 'EX', EXPIRED_FLAG_TTL_SECONDS, 'NX')
      .then((result) => result === 'OK')
      .catch(() => true);
    if (isNews) {
      payload.logger.warn(
        'The Cevi.DB session has expired. Syncs lose the scraped fields and every write to Cevi.DB fails until a new browser cookie is stored in the Cevi.DB session settings.',
      );
    }
    return 'expired';
  }

  const wasReportedExpired = await flags
    .del(EXPIRED_FLAG_KEY)
    .then((removed) => removed > 0)
    .catch(() => false);
  if (wasReportedExpired) {
    payload.logger.info('The Cevi.DB session works again.');
  }
  return 'alive';
};

/**
 * Uses the stored Cevi.DB browser session once, so that it does not time out.
 *
 * The cookie in the Cevi.DB session settings is a copy of somebody's browser session, and
 * Hitobito ends a session after thirty minutes without a request. Our own use is far
 * sparser than that: a nightly sync, a bill run now and then. Without this the session is
 * gone by the time it is needed, and the first sign of it is a write-back that fails for
 * every registration of a run.
 *
 * Any page that needs a signed-in person counts as a request. The start page is one, and
 * Hitobito redirects it to that person's own profile.
 *
 * This cannot bring a session back. One that somebody ended by signing out stays ended and
 * needs a new cookie; that is logged once per day rather than on every run.
 *
 * What it found is kept for the page of the session, see `readCeviDatabaseSessionStatus`.
 *
 * @param ping requests a page with the given cookie; replaced in tests
 */
export const keepCeviDatabaseSessionAlive = async (
  payload: Payload,
  flags: FlagStore,
  ping: Ping = requestStartPage,
): Promise<CeviDatabaseSessionState> => {
  const settings = await payload.findGlobal({
    slug: 'registration-management',
    context: { internal: true },
  });
  const browserCookie = (settings.browserCookie ?? '').trim();
  const state =
    browserCookie === ''
      ? 'no-cookie'
      : await requestWithSession(payload, flags, browserCookie, ping);

  if (state !== 'unreachable') await rememberCeviDatabaseAnswer(flags);
  if (state !== 'no-cookie') {
    await rememberCeviDatabaseSessionStatus(flags, state, settings.updatedAt ?? '');
  }
  return state;
};
