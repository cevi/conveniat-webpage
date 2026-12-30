import { environmentVariables } from '@/config/environment-variables';
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/** How long the link in a login notification works. */
export const TOKEN_LIFETIME_SECONDS = 14 * 24 * 60 * 60;

/** Where the link in a login notification leads. */
export const LOGIN_REPORT_PATH = '/login/report';

let key: Buffer | undefined;

const signatureOf = (payload: string): Buffer => {
  key ??= Buffer.from(
    hkdfSync('sha256', environmentVariables.PAYLOAD_SECRET, '', 'conveniat27 login report', 32),
  );
  return createHmac('sha256', key).update(payload).digest().subarray(0, 16);
};

/**
 * The token of the "Warst du das nicht?" link: the id of the login's audit entry and an expiry,
 * signed. It needs no session, because whoever reads the notification may not be logged in on that
 * device, and it says nothing but which entry it is about.
 */
export const createLoginReportToken = (loginEventId: string, now: Date = new Date()): string => {
  const payload = `${loginEventId}.${Math.floor(now.getTime() / 1000) + TOKEN_LIFETIME_SECONDS}`;
  return `${payload}.${signatureOf(payload).toString('base64url')}`;
};

/** The id of the login entry a token names, or undefined for a token that is forged or expired. */
export const readLoginReportToken = (
  token: string | undefined,
  now: Date = new Date(),
): string | undefined => {
  const [loginEventId, expiry, signature, ...rest] = (token ?? '').split('.');
  if (loginEventId === undefined || expiry === undefined || signature === undefined) return;
  if (rest.length > 0 || !/^[\da-f-]{36}$/.test(loginEventId)) return;
  const given = Buffer.from(signature, 'base64url');
  const expected = signatureOf(`${loginEventId}.${expiry}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return;
  return Number(expiry) * 1000 > now.getTime() ? loginEventId : undefined;
};

/** The link in a login notification. */
export const loginReportUrl = (loginEventId: string): string =>
  `${environmentVariables.APP_HOST_URL}${LOGIN_REPORT_PATH}?t=${createLoginReportToken(loginEventId)}`;
