import { createHash, randomBytes } from 'node:crypto';

/*
A guest link carries a random secret and no JWT. Payload, the previews and Auth.js accept tokens
signed with the same `JWT_SECRET`, so a signed guest token could be taken for one of theirs; a
random one opens nothing but the link whose hash is stored.
*/

const SECRET = /^[\w-]{43}$/;

const createSecret = (): string => randomBytes(32).toString('base64url');

export const hashSecret = (secret: string): string =>
  createHash('sha256').update(secret).digest('hex');

/** The secret of a new link, which is shown once, and the hash that is stored. */
export const createGuestToken = (): { token: string; tokenHash: string } => {
  const token = createSecret();
  return { token, tokenHash: hashSecret(token) };
};

/** Whether a text can be the secret of a link at all. */
export const isGuestToken = (value: unknown): value is string =>
  typeof value === 'string' && SECRET.test(value);

/** What the cookie of a guest holds: the secret of the link, and one of this browser alone. */
export interface GuestCookie {
  token: string;
  browserSecret: string;
}

/** One cookie per page, so that a guest of two pages is a guest on both. */
export const guestCookieName = (pageId: string): string => `concept-guest-${pageId}`;

export const createGuestCookie = (token: string): string => `${token}.${createSecret()}`;

export const parseGuestCookie = (value: string | undefined): GuestCookie | undefined => {
  const [token, browserSecret, ...rest] = (value ?? '').split('.');
  return isGuestToken(token) && isGuestToken(browserSecret) && rest.length === 0
    ? { token, browserSecret }
    : undefined;
};
