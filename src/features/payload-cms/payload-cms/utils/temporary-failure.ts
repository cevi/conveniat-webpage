import { isRateLimitRejection } from '@/features/payload-cms/payload-cms/utils/rate-limit-rejection';

/**
 * Why a mail cannot be sent right now, although it may be later.
 *
 * - `limit`: the server's limit of outgoing mail is reached.
 * - `server`: the server cannot be reached, or takes no mail at the moment.
 * - `mail`: the server put off this one mail, like for a recipient it has to check first.
 */
export type TemporaryFailure = 'limit' | 'server' | 'mail';

/** The time limits nodemailer sets before it hands over anything of the mail. */
const TIMEOUTS_BEFORE_THE_MAIL = new Set<unknown>([
  'CONNECT_TIMEOUT',
  'GREETING_TIMEOUT',
  'UPGRADE_TIMEOUT',
]);

/** The commands whose refusal is about the recipients or the text rather than the server. */
const COMMANDS_ABOUT_THE_MAIL = new Set<unknown>(['RCPT TO', 'DATA']);

/** "421 Service not available, closing transmission channel", whatever it answers. */
const SERVICE_NOT_AVAILABLE = 421;

/**
 * Whether no connection was made. A server with several addresses, like one for IPv4 and one for
 * IPv6, is tried on each, and the error then holds the failure of every one.
 */
const isConnectFailure = (error: unknown): boolean =>
  error instanceof AggregateError
    ? error.errors.length > 0 && error.errors.every((inner) => isConnectFailure(inner))
    : error instanceof Error && (error as NodeJS.ErrnoException).syscall === 'connect';

/**
 * Whether the mail can be sent again later without anybody getting it twice, and why it failed.
 *
 * Only what proves that the server did not take the mail counts: no connection was made, or the
 * server answered with a temporary refusal (4xx). A connection that breaks later on proves
 * nothing, as the server may have taken the mail and only its answer got lost, and nodemailer
 * reports such a break the same way whenever it happens. That stays a failure for a person.
 *
 * @param error what `payload.sendEmail` threw
 */
export const temporaryFailureOf = (error: unknown): TemporaryFailure | undefined => {
  if (isRateLimitRejection(error)) return 'limit';
  if (!(error instanceof Error)) return undefined;

  const { code, timeoutType, responseCode, command } = error as Error & Record<string, unknown>;
  if (typeof responseCode === 'number') {
    if (responseCode < 400 || responseCode >= 500) return undefined;
    return responseCode !== SERVICE_NOT_AVAILABLE && COMMANDS_ABOUT_THE_MAIL.has(command)
      ? 'mail'
      : 'server';
  }
  const neverConnected =
    code === 'EDNS' || isConnectFailure(error) || TIMEOUTS_BEFORE_THE_MAIL.has(timeoutType);
  return neverConnected ? 'server' : undefined;
};

/** How long a mail is tried again before it counts as failed, so that somebody notices. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Whether the mail has met nothing but temporary failures for a day.
 *
 * Counts back through the attempts on its row, up to one that ended differently or one a person
 * started. Entries that are no attempt, like the recipients left out of one or a delivery report
 * of an earlier one, have neither time and are passed over. Refusals for the server's limit do not count: then the server works, and a queue of
 * bills may wait for days.
 *
 * @param results the `smtpResults` of the mail, a `json` column
 */
export const isTimeToGiveUp = (results: unknown, now = Date.now()): boolean => {
  let failingSince = now;
  for (const stored of Array.isArray(results) ? (results as unknown[]).toReversed() : []) {
    if (typeof stored !== 'object' || stored === null) break;
    const { temporary, sentAt, retriggeredAt } = stored as Record<string, unknown>;
    if (sentAt === undefined && retriggeredAt === undefined) continue;
    if (temporary !== true) break;
    const at = Date.parse(String(retriggeredAt ?? sentAt));
    if (!Number.isNaN(at)) failingSince = at;
    if (retriggeredAt !== undefined) break;
  }
  return now - failingSince >= GIVE_UP_AFTER_MS;
};
