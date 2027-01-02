import { environmentVariables } from '@/config/environment-variables';
import { getActingPayloadGroups } from '@/features/payload-cms/payload-cms/access-rules/admin-mode-groups';
import type { User } from '@/features/payload-cms/payload-types';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';
import { HitobitoNextAuthUserSchema } from '@/types/hitobito-next-auth-user';
import { getCachedSession } from '@/utils/auth';
import type { AuthStrategyFunction, BasePayload } from 'payload';

/**
 * Checks if the provided NextAuth user object is considered valid based on the Zod schema.
 *
 * @param {unknown} user - The NextAuth user object to validate.
 * @returns {user is HitobitoNextAuthUser} `true` if the user meets all validity criteria, `false` otherwise.
 */
export const isValidNextAuthUser = (user?: unknown): user is HitobitoNextAuthUser => {
  return HitobitoNextAuthUserSchema.safeParse(user).success;
};

/**
 * Attempts to find a Payload user document corresponding to a given NextAuth user
 * based on the `cevi_db_uuid`.
 *
 * @param {BasePayload} payload - The Payload instance.
 * @param {HitobitoNextAuthUser} nextAuthUser - The NextAuth user object
 *
 * @returns {Promise<User | undefined>} A promise that resolves to the found Payload user document,
 *   or `undefined` if the NextAuth user is invalid or no corresponding user is found.
 */
export async function getPayloadUserFromNextAuthUser(
  payload: BasePayload,
  nextAuthUser: HitobitoNextAuthUser,
): Promise<User | undefined> {
  if (!isValidNextAuthUser(nextAuthUser)) return undefined;

  return await payload
    .find({
      collection: 'users',
      where: { id: { equals: nextAuthUser.uuid } },
      limit: 1,
    })
    .then((response) => response.docs[0]);
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Whether a request may act with the login cookie. The cookie alone does not tell: it is
 * `SameSite=Lax`, so a browser also sends it along from a page on a sibling subdomain, which is the
 * same site, and a multipart form needs no preflight.
 *
 * Payload passes the method only with the request of its REST API. Without it (the admin panel's
 * pages and server functions, `payload.auth({ headers })`) only an `Origin` is checked: a browser
 * sends one with every request but a GET or HEAD, and none with a GET navigation, so a link from
 * another site still opens the admin panel logged in.
 *
 * A request without `Origin` and `Sec-Fetch-Site` comes from no browser, and only a browser adds
 * the cookie of its own accord: a client without both headers sent the cookie on purpose.
 *
 * @param headers - the headers of the request
 * @param method - its method, when Payload passes it
 * @returns whether the request comes from a page of this site, or from no browser at all
 */
export const isFromThisSite = (headers: Headers, method: string | undefined): boolean => {
  if (method !== undefined && SAFE_METHODS.has(method.toUpperCase())) return true;
  const origin = headers.get('origin');
  if (origin !== null) return origin === new URL(environmentVariables.APP_HOST_URL).origin;
  if (method === undefined) return true;
  const fetchSite = headers.get('sec-fetch-site');
  return fetchSite === null || fetchSite === 'same-origin';
};

/**
 * Payload's auth strategy for a Cevi.DB session. No user is `null`, as Payload's contract has it:
 * `payload.auth()` passes the value on, and its callers check for `null`. A request that changes
 * something from a page of another site gets no user, see {@link isFromThisSite}.
 *
 * Without admin mode the user lacks every group that opens the admin panel, see
 * `admin-mode-groups.ts`; `member_group_ids` names them all. The stored user keeps its groups.
 */
export const getAuthenticateUsingCeviDB: AuthStrategyFunction = async ({
  payload,
  headers,
  req,
}) => {
  if (!isFromThisSite(headers, req?.method)) {
    payload.logger.warn(
      {
        'http.request.method': req?.method,
        'http.request.header.origin': headers.get('origin'),
        'http.request.header.sec-fetch-site': headers.get('sec-fetch-site'),
      },
      'Refused the login of a request from another site',
    );
    return { user: null };
  }

  const session = await getCachedSession();
  const validationResult = HitobitoNextAuthUserSchema.safeParse(session?.user);

  if (!validationResult.success) {
    return { user: null };
  }

  const nextAuthUser = validationResult.data;
  const user = await getPayloadUserFromNextAuthUser(payload, nextAuthUser);

  if (!user) {
    return { user: null };
  }

  const isAdminMode = nextAuthUser.admin_mode_until !== undefined;
  return {
    user: {
      ...user,
      ...(user.groups === undefined
        ? {}
        : {
            groups: getActingPayloadGroups(user.groups, isAdminMode),
            member_group_ids: user.groups.map((group) => group.id),
          }),
      collection: 'users',
    },
  };
};
