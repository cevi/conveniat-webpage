import { environmentVariables } from '@/config/environment-variables';
import { defineCounter } from '@/lib/telemetry/metrics';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('els-webhook');

/** The ELS answers within this time or the attempt counts as failed, as the ELS asks. */
const REQUEST_TIMEOUT_MS = 5000;

/** Where the ELS is and how to sign in to it. */
export interface ElsConnection {
  /** e.g. `https://zentrale.example.ch`, without a trailing slash */
  baseUrl: string;
  token: string;
}

/** Why a deployment has no connection to the ELS. */
export type ElsConnectionGap = 'url_missing' | 'token_missing' | 'url_invalid' | 'url_not_https';

/** Plain HTTP is taken for an ELS on the same machine only, for a local test. */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Reads the connection from `ELS_WEBHOOK_URL` and `ELS_WEBHOOK_TOKEN`. HTTPS only: the token
 * must not cross the network in the clear.
 */
export const parseElsConnection = (
  url: string | undefined,
  token: string | undefined,
): ElsConnection | ElsConnectionGap => {
  if (url === undefined || url.trim() === '') return 'url_missing';
  if (token === undefined || token.trim() === '') return 'token_missing';
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return 'url_invalid';
  }
  const isLoopbackHttp = parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isLoopbackHttp) return 'url_not_https';
  return { baseUrl: parsed.href.replace(/\/+$/, ''), token: token.trim() };
};

const globalForEls = globalThis as unknown as { elsConnectionGapLogged: boolean | undefined };

/**
 * The connection to the ELS, or undefined when this deployment has none. A missing or unusable
 * value is logged once per process, not with every alert.
 */
export const readElsConnection = (): ElsConnection | undefined => {
  const connection = parseElsConnection(
    environmentVariables.ELS_WEBHOOK_URL,
    environmentVariables.ELS_WEBHOOK_TOKEN,
  );
  if (typeof connection === 'object') return connection;
  if (globalForEls.elsConnectionGapLogged !== true) {
    globalForEls.elsConnectionGapLogged = true;
    logger.warn('The ELS webhook is switched on, but this deployment has no usable ELS address', {
      'els.config_gap': connection,
    });
  }
  return undefined;
};

/** The two endpoints of the ELS this deployment calls. */
export type ElsEndpoint = 'notrufe' | 'verbindung';

/**
 * What became of a request: `accepted` for 200, `invalid` for 400, `unauthorized` for 401,
 * `misdirected` for 404 and 415, `unavailable` for any other answer, and `unreachable` when no
 * answer came: a timeout, no network, a redirect.
 */
export type ElsOutcome =
  'accepted' | 'invalid' | 'unauthorized' | 'misdirected' | 'unavailable' | 'unreachable';

const requests = defineCounter<{ endpoint: ElsEndpoint; outcome: ElsOutcome }>({
  scope: 'els-webhook',
  name: 'els_webhook_requests_total',
  description: 'Requests to the Einsatzleitsystem, by endpoint and outcome',
});

/** Sorts an HTTP status into an outcome, see `ElsOutcome`. */
export const outcomeOfStatus = (status: number): ElsOutcome => {
  if (status === 200) return 'accepted';
  if (status === 400) return 'invalid';
  if (status === 401) return 'unauthorized';
  if (status === 404 || status === 415) return 'misdirected';
  return 'unavailable';
};

/** The answer of the ELS: its status, and its body when it accepted the request. */
export interface ElsResponse {
  outcome: ElsOutcome;
  /** undefined when no answer came */
  status: number | undefined;
  body: unknown;
}

/**
 * Posts a JSON body to `/api/v1/<endpoint>` of the ELS. Never throws, and follows no redirect,
 * which could hand the token to another address.
 */
export const postToEls = async (
  connection: ElsConnection,
  endpoint: ElsEndpoint,
  body: unknown,
): Promise<ElsResponse> => {
  let response: Response;
  try {
    response = await fetch(`${connection.baseUrl}/api/v1/${endpoint}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${connection.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    // the error names the address at most, but a fetch error is not worth its stack per minute
    requests.add(1, { endpoint, outcome: 'unreachable' });
    return { outcome: 'unreachable', status: undefined, body: undefined };
  }

  const outcome = outcomeOfStatus(response.status);
  requests.add(1, { endpoint, outcome });
  if (outcome !== 'accepted') {
    await response.body?.cancel().catch(() => {});
    return { outcome, status: response.status, body: undefined };
  }
  const answer: unknown = await response.json().catch(() => ({}));
  return { outcome, status: response.status, body: answer };
};
