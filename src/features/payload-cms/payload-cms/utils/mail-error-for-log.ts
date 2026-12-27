/** What says why a mail failed. Every other field may name the people it was addressed to. */
const LOGGED_FIELDS = ['code', 'originalCode', 'responseCode', 'command', 'response'] as const;

/** Deep enough for a wrapped database or socket error, finite for a loop. */
const MAX_CAUSE_DEPTH = 3;

const EMAIL_ADDRESS = /(?:"[^"]*"|[^\s"<>(),:;[\]]+)@[^\s"<>(),:;]+/g;

/** Replaces every email address in a text, like the one a mail server quotes in its reply. */
export const maskEmailAddresses = (text: string): string =>
  text.replaceAll(EMAIL_ADDRESS, '[address]');

/**
 * The error of a failed mail as it may be logged: its type, codes, stack and the server's
 * reply, without the addresses.
 *
 * The logger writes out every field of an error, and nodemailer puts the recipients into
 * `rejected`, `rejectedErrors` and `recipient`, so only the fields named above are copied.
 * The address itself is on the `outgoing-emails` row, behind its access rules.
 */
export const mailErrorForLog = (error: unknown, depth = 0): Error => {
  if (!(error instanceof Error)) return new Error(maskEmailAddresses(String(error)));

  const logged = new Error(maskEmailAddresses(error.message));
  logged.name = error.name;
  // Only the frames: a stack starts with the message as it was when the error was created.
  const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  logged.stack = [`${logged.name}: ${logged.message}`, ...frames].join('\n');

  for (const field of LOGGED_FIELDS) {
    const value = (error as unknown as Record<string, unknown>)[field];
    if (typeof value === 'number') Object.assign(logged, { [field]: value });
    if (typeof value === 'string') Object.assign(logged, { [field]: maskEmailAddresses(value) });
  }
  if (error.cause instanceof Error && depth < MAX_CAUSE_DEPTH) {
    logged.cause = mailErrorForLog(error.cause, depth + 1);
  }
  return logged;
};
