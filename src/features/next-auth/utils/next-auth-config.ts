import { environmentVariables } from '@/config/environment-variables';
import {
  endAdminModeOfToken,
  findAdminSessionOfToken,
  openAdminModeOfLogin,
} from '@/features/next-auth/admin-mode/admin-mode';
import {
  isFirstEndOfRevokedSession,
  isSessionRevoked,
  revokeSession,
} from '@/features/next-auth/login-audit/revoked-sessions';
import {
  auditLogin,
  auditSessionEnd,
  noteCallbackError,
} from '@/features/next-auth/login-audit/session-audit';
import type { HitobitoProfile } from '@/features/next-auth/types/hitobito-profile';
import {
  isLoginBlocked,
  isUserBlocked,
  USER_BLOCKED_ERROR,
} from '@/features/next-auth/user-blocks/user-blocks';
import { createAuthJsLogger } from '@/features/next-auth/utils/auth-js-logger';
import { reportSessionTokenKept } from '@/features/next-auth/utils/session-token-change';
import {
  REFRESH_DEADLINE_MS,
  shareRefreshAcrossReplicas,
} from '@/features/next-auth/utils/shared-refresh';
import {
  isDeviceSigningOut,
  releasePushOfSigningOutDevice,
} from '@/features/next-auth/utils/signing-out-device';
import { getActingGroupIds } from '@/features/payload-cms/payload-cms/access-rules/admin-mode-groups';
import { recordGroupChanges } from '@/features/payload-cms/payload-cms/audit-log/record-group-changes';
import type { User } from '@/features/payload-cms/payload-types';
import { measureCeviDatabaseFetch, routeTemplate } from '@/lib/hitobito/request-metrics';
import { withCeviDatabaseUserAgent } from '@/lib/hitobito/user-agent';
import { defineCounter } from '@/lib/telemetry/metrics';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import { withSpan } from '@/utils/tracing-helpers';
import { SpanStatusCode, trace } from '@opentelemetry/api';
import type { NextAuthConfig } from 'next-auth';
import { customFetch } from 'next-auth';
import type { JWT } from 'next-auth/jwt';
import { randomUUID } from 'node:crypto';
import type { BasePayload } from 'payload';
import { getPayload } from 'payload';
import { Agent, setGlobalDispatcher } from 'undici';
import { z } from 'zod';

/**
 * The token refresh is the one flow here whose *successes* have to be visible, not just its
 * failures. `console.log` is not bridged into Loki (see `@/utils/otel-console-bridge`), so the
 * terminal `invalid_grant` errors arrived without the attempts they came out of - no user, no
 * reason, and no denominator to tell a user whose Hitobito authorisation genuinely expired from
 * a refresh this app broke itself. Everything on that path goes through the structured logger.
 */
const logger = createLogger('next-auth');

const TokenIdentitySchema = z.object({
  uuid: z.string({
    error: (issue) => (issue.input === undefined ? 'uuid missing from token' : undefined),
  }),
  cevi_db_uuid: z.number({
    error: (issue) => (issue.input === undefined ? 'cevi_db_uuid missing from token' : undefined),
  }),
});

/**
 * The agent every request of the server goes through.
 *
 * `pipelining: 0` turns HTTP keep-alive off: each request opens its own connection, so none is
 * sent over one that the remote server closed while it was idle. The two keep-alive timeouts
 * have no effect as long as that is set.
 */
const customAgent = new Agent({
  keepAliveTimeout: 4000,
  keepAliveMaxTimeout: 4000,
  headersTimeout: 5000,
  bodyTimeout: 10_000,
  connect: {
    timeout: 5000,
    keepAlive: true, // TCP level keep-alive
  },
  pipelining: 0,
  connections: 50,
});
setGlobalDispatcher(customAgent);

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
}

const HITOBITO_BASE_URL = environmentVariables.HITOBITO_BASE_URL;
const HITOBITO_FORWARD_URL = environmentVariables.HITOBITO_FORWARD_URL;
const CEVI_DB_CLIENT_ID = environmentVariables.CEVI_DB_CLIENT_ID;
const CEVI_DB_CLIENT_SECRET = environmentVariables.CEVI_DB_CLIENT_SECRET;

/**
 * How long a session lives after its last token refresh, in seconds. Hitobito keeps a refresh
 * token for the days set on the OAuth application, counted from the refresh that issued it, and
 * its cleanup job deletes it after that. A session cookie that outlived it would only be refused
 * at its next refresh. The cookie is issued anew with every refresh, so with the same lifetime it
 * always ends first, and the user is simply signed out instead.
 */
const CEVI_DB_REFRESH_TOKEN_LIFETIME =
  environmentVariables.CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS * 24 * 60 * 60;

type UserGroup = NonNullable<User['groups']>[number];

/**
 * Maps Hitobito profile roles to user groups structure.
 */
function mapProfileRolesToGroups(roles: HitobitoProfile['roles']): UserGroup[] {
  return roles.map((role) => ({
    id: role.group_id,
    name: role.group_name,
    role_name: role.role_name,
    role_class: role.role_class,
  }));
}

/**
 * Checks if the groups list of the user has changed compared to the incoming roles.
 */
function hasUserGroupsChanged(
  existingGroups: User['groups'],
  incomingRoles: HitobitoProfile['roles'],
): boolean {
  const currentGroups = Array.isArray(existingGroups) ? existingGroups : [];
  if (currentGroups.length !== incomingRoles.length) {
    return true;
  }
  return !incomingRoles.every((newG) =>
    currentGroups.some(
      (existingG) =>
        existingG.id === newG.group_id &&
        existingG.name === newG.group_name &&
        existingG.role_name === newG.role_name &&
        existingG.role_class === newG.role_class,
    ),
  );
}

/**
 * Checks if any critical profile attributes (email, name, groups) have changed.
 */
function hasUserProfileChanged(existingUser: User, incomingProfile: HitobitoProfile): boolean {
  const newFullName = incomingProfile.first_name + ' ' + incomingProfile.last_name;
  const existingNickname = existingUser.nickname ?? undefined;
  const incomingNickname = incomingProfile.nickname ?? undefined;

  return (
    hasUserGroupsChanged(existingUser.groups, incomingProfile.roles) ||
    existingUser.fullName !== newFullName ||
    existingNickname !== incomingNickname ||
    existingUser.email !== incomingProfile.email
  );
}

/**
 * Determines whether user changes require queueing a chat membership sync.
 */
function shouldSyncAnnouncementChats(
  existingUser: User,
  incomingProfile: HitobitoProfile,
): boolean {
  const newFullName = incomingProfile.first_name + ' ' + incomingProfile.last_name;
  const existingNickname = existingUser.nickname ?? undefined;
  const incomingNickname = incomingProfile.nickname ?? undefined;

  return (
    hasUserGroupsChanged(existingUser.groups, incomingProfile.roles) ||
    existingUser.fullName !== newFullName ||
    existingNickname !== incomingNickname
  );
}

/**
 * Fetches the user from the Payload CMS and saves it if it does not exist.
 * @param payload
 * @param userProfile
 */
export async function saveAndFetchUserFromPayload(
  payload: BasePayload,
  userProfile: HitobitoProfile,
): Promise<User> {
  return await withSpan('saveAndFetchUserFromPayload', async () => {
    // Ensure the id is a number - Hitobito may return it as a string in some cases
    const ceviDatabaseUuid =
      typeof userProfile.id === 'string' ? Number.parseInt(userProfile.id, 10) : userProfile.id;

    if (Number.isNaN(ceviDatabaseUuid)) {
      throw new TypeError(`Invalid user ID from Hitobito: ${userProfile.id}`);
    }

    const userData = {
      cevi_db_uuid: ceviDatabaseUuid,
      groups: mapProfileRolesToGroups(userProfile.roles),
      email: userProfile.email,
      fullName: userProfile.first_name + ' ' + userProfile.last_name,
      nickname: userProfile.nickname,
    };

    // Phase 1: Try to find an existing user by cevi_db_uuid
    const matchedByUuid = await payload.find({
      collection: 'users',
      where: { cevi_db_uuid: { equals: ceviDatabaseUuid } },
      limit: 1,
    });

    if (matchedByUuid.totalDocs > 1) {
      throw new Error('Multiple users found with the same UUID');
    }

    // User already exists by UUID — update and return if changed
    const existingUser = matchedByUuid.docs[0];
    if (matchedByUuid.totalDocs === 1 && existingUser !== undefined) {
      if (!hasUserProfileChanged(existingUser, userProfile)) {
        return existingUser;
      }

      const newFullName = userProfile.first_name + ' ' + userProfile.last_name;
      const updatedUser = await payload.update({
        collection: 'users',
        id: existingUser.id,
        data: {
          groups: mapProfileRolesToGroups(userProfile.roles),
          email: userProfile.email,
          fullName: newFullName,
          nickname: userProfile.nickname,
        },
      });
      await recordGroupChanges(existingUser.id, existingUser.groups, updatedUser.groups);

      // Queue background job to sync announcement channels if groups, nickname or name changed
      if (shouldSyncAnnouncementChats(existingUser, userProfile)) {
        await payload.jobs.queue({
          task: 'syncNewUserAnnouncementChats',
          input: { userId: existingUser.id },
        });
      }

      return updatedUser;
    }

    // Phase 2: No UUID match — try to find by email (for manually created / CSV-imported users)
    const matchedByEmail = await payload.find({
      collection: 'users',
      where: { email: { equals: userProfile.email } },
      limit: 1,
    });

    const userWithSameEmail = matchedByEmail.docs[0];
    if (matchedByEmail.totalDocs === 1 && userWithSameEmail !== undefined) {
      // Only a user nobody has logged into yet may be claimed by its email. One that already
      // carries a Cevi.DB id belongs to another person, and rewriting that id would hand its
      // roles, chats and Hof over to whoever holds the address in Cevi.DB today. The email is
      // unique, so there is no second user to create either, and the login ends here.
      if (typeof userWithSameEmail.cevi_db_uuid === 'number') {
        logger.warn('Refused to link a Cevi.DB login to a user of another Cevi.DB person', {
          'auth.user_uuid': userWithSameEmail.id,
          'hitobito.person_id': ceviDatabaseUuid,
          'hitobito.linked_person_id': userWithSameEmail.cevi_db_uuid,
        });
        throw new Error('Email already belongs to a user linked to another Cevi.DB person');
      }

      // Link the existing user by setting their cevi_db_uuid
      const updatedUser = await payload.update({
        collection: 'users',
        id: userWithSameEmail.id,
        data: userData,
      });
      await recordGroupChanges(updatedUser.id, userWithSameEmail.groups, updatedUser.groups);

      // Queue background job to sync announcement channels for first-time login
      await payload.jobs.queue({
        task: 'syncNewUserAnnouncementChats',
        input: { userId: updatedUser.id },
      });

      return updatedUser;
    }

    // Phase 3: No match at all — create a new user
    const newUser = await payload.create({
      collection: 'users',
      data: userData,
    });
    await recordGroupChanges(newUser.id, [], newUser.groups);

    // Queue background job to sync announcement channels for first-time login
    await payload.jobs.queue({
      task: 'syncNewUserAnnouncementChats',
      input: { userId: newUser.id },
    });

    return newUser;
  });
}

interface RetryOptions {
  maxAttempts?: number;
  isRetryable?: (error: unknown) => boolean;
  /** Epoch milliseconds after which no further attempt starts. */
  deadline?: number | undefined;
}

/**
 * Runs `request` again when it throws, after a pause of one second, then two, as long as the
 * pause ends before `deadline`. An HTTP error is an answer and does not throw.
 */
async function withRetry<T>(
  url: string,
  request: () => Promise<T>,
  { maxAttempts = 3, isRetryable = (): boolean => true, deadline }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      logger.warn('Fetch attempt against Hitobito failed', {
        'http.url': url,
        'retry.attempt': attempt,
        'retry.max_attempts': maxAttempts,
        error,
      });
      const pause = 500 * Math.pow(2, attempt);
      const isPastDeadline = deadline !== undefined && Date.now() + pause >= deadline;
      if (attempt >= maxAttempts || !isRetryable(error) || isPastDeadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
}

/** A fetch to Cevi.DB, aborted at `deadline` (epoch milliseconds) when one is given. */
function fetchFromHitobito(
  url: string,
  options: RequestInit,
  deadline?: number,
): Promise<Response> {
  const signal =
    deadline === undefined ? undefined : AbortSignal.timeout(Math.max(0, deadline - Date.now()));
  return measureCeviDatabaseFetch(
    { channel: 'oauth', method: options.method ?? 'GET', route: routeTemplate(url) },
    () =>
      fetch(url, {
        ...withCeviDatabaseUserAgent(options),
        cache: 'no-store',
        ...(signal === undefined ? {} : { signal }),
      }),
  );
}

/**
 * Fetches the profile of the user an access token belongs to. The body is read as part of the
 * attempt, because the connection can still break after the headers arrived. The body of a
 * refusal is not read: nobody needs it, and a refresh must keep its new tokens without it.
 */
async function fetchProfile(
  accessToken: string,
  deadline?: number,
): Promise<{ status: number; body: string | undefined }> {
  const url = `${HITOBITO_BASE_URL}/oauth/profile`;
  return await withRetry(
    url,
    async () => {
      const response = await fetchFromHitobito(
        url,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-Scope': 'with_roles',
          },
        },
        deadline,
      );
      return { status: response.status, body: response.ok ? await response.text() : undefined };
    },
    { deadline },
  );
}

const CONNECTION_ERROR_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'UND_ERR_SOCKET']);

/** Whether `fetch` threw because the connection was refused or broke, and not on a timeout. */
function isConnectionError(error: unknown): boolean {
  const cause =
    error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined;
  return typeof cause?.code === 'string' && CONNECTION_ERROR_CODES.has(cause.code);
}

/**
 * Stores a Hitobito profile on the Payload user, whose groups are what the admin panel checks.
 * Says whether that worked instead of throwing, because a refresh that could not store the
 * profile still has new tokens to hand out.
 */
async function syncProfileToPayload(profile: HitobitoProfile): Promise<boolean> {
  try {
    const config = await import('@payload-config');
    const payload = await getPayload({ config: config.default });
    await saveAndFetchUserFromPayload(payload, profile);
    return true;
  } catch (error) {
    logger.error('Failed to sync user with Payload DB during token refresh', {
      error,
    });
    return false;
  }
}

/**
 * How long a session waits before it asks Cevi.DB for its groups again on the user's request.
 * Anybody signed in can post a session update, so without it one client could turn every request
 * into a call to Cevi.DB.
 */
const SECONDS_BETWEEN_REQUESTED_SYNCS = 60;

const isWithinSyncInterval = (unixSeconds: number | undefined): boolean =>
  typeof unixSeconds === 'number' &&
  Date.now() / 1000 - unixSeconds < SECONDS_BETWEEN_REQUESTED_SYNCS;

/**
 * Whether the session has to wait before it may ask again. A failed attempt counts like a sync,
 * so that Cevi.DB being down does not turn every press of the button into another call to it.
 */
const mustWaitForRequestedSync = (token: JWT): boolean =>
  isWithinSyncInterval(token.groups_synced_at) || isWithinSyncInterval(token.sync_requested_at);

/** Whether a session update asks to end admin mode, see `endAdminMode`. */
const isEndOfAdminModeAsked = (update: unknown): boolean =>
  typeof update === 'object' &&
  update !== null &&
  (update as { endAdminMode?: unknown }).endAdminMode === true;

/**
 * What the `jwt` callback answers to end a session: Auth.js clears the session cookie instead of
 * re-signing it, and the user goes back through the Cevi.DB login.
 */
// Auth.js ends a session on null, not on undefined
const SESSION_ENDED = null;

/** Why a session asked Cevi.DB for a new access token. */
type RefreshReason =
  'user_requested' | 'missing_expires_at' | 'token_expired' | 'token_approaching_expiry';

/** How a refresh against Cevi.DB ended. */
type RefreshOutcome =
  /** New tokens: the session goes on. */
  | 'renewed'
  /** Cevi.DB refused the refresh token for good: the session ends. */
  | 'refused'
  /** Cevi.DB could not be reached: the session goes on with what it has. */
  | 'unreachable';

/**
 * Every refresh this app sends to Cevi.DB, once, whichever request or replica started it. The
 * share of `refused` among them says whether sessions end because their refresh token ran out or
 * because something here spends it twice. `cevidb_request_duration_seconds` cannot tell: its
 * `/oauth/token` route also counts the sign-in, and a retry once per attempt.
 */
const refreshCounter = defineCounter<{ outcome: RefreshOutcome; reason: RefreshReason }>({
  scope: 'next-auth',
  name: 'auth_session_refreshes_total',
  description: 'Session refreshes against Cevi.DB, by outcome and by why the session refreshed',
});

const outcomeOf = (outcome: JWT | null | undefined): RefreshOutcome => {
  if (outcome === null) return 'refused';
  if (outcome === undefined) return 'unreachable';
  return 'renewed';
};

/**
 * Dates the refresh token a refresh answered with. A session from before these fields existed
 * gets its id here, at its first refresh. Without a new refresh token the old one, and its age,
 * stay.
 */
const refreshedSession = (
  token: JWT,
  newRefreshToken: string | undefined,
): Pick<JWT, 'session_id' | 'refreshed_at'> => ({
  session_id: token.session_id ?? randomUUID(),
  refreshed_at: newRefreshToken === undefined ? token.refreshed_at : Math.floor(Date.now() / 1000),
});

/**
 * Which session failed to refresh and how old its refresh token was. Cevi.DB keeps a refresh
 * token for `CEVI_DB_REFRESH_TOKEN_LIFETIME`, and the session cookie lives exactly as long, so a
 * refusal of a younger one means the token was used up elsewhere, not that it ran out. Both are
 * missing on a session that has not been refreshed since they were introduced.
 */
const sessionAgeAttributes = (token: JWT): Record<string, string | number> => ({
  ...(token.session_id === undefined ? {} : { 'auth.session_id': token.session_id }),
  ...(token.refreshed_at === undefined
    ? {}
    : { 'auth.refresh_token_age_seconds': Math.floor(Date.now() / 1000) - token.refreshed_at }),
});

/** Spare time for clocks and slow refreshes before a refresh token counts as run out. */
const REFRESH_TOKEN_EXPIRY_MARGIN_SECONDS = 60 * 60;

/**
 * Whether a refresh token Cevi.DB refused was used up elsewhere: it is younger than its lifetime,
 * so it did not run out. Cevi.DB hands out a new refresh token at every refresh and refuses the
 * old one, so another copy of this session cookie refreshed first (OAuth 2.0 Security BCP,
 * RFC 9700 section 4.14.2). A session from before `refreshed_at` existed cannot tell.
 */
const isUsedUpElsewhere = (token: JWT): boolean =>
  token.refreshed_at !== undefined &&
  Math.floor(Date.now() / 1000) - token.refreshed_at <
    CEVI_DB_REFRESH_TOKEN_LIFETIME - REFRESH_TOKEN_EXPIRY_MARGIN_SECONDS;

/**
 * Ends every copy of a session whose refresh token was used up elsewhere, at their next request.
 * The copy that was refused ends anyway, so for a cookie that only lost a response this changes
 * nothing; a copy somebody took keeps the newer refresh token and would otherwise go on for the
 * whole lifetime of the session.
 */
const endCopiesOfSession = async (token: JWT): Promise<void> => {
  if (token.session_id === undefined) return;
  logger.warn('A refresh token was used up by another copy of its session', {
    'auth.user_uuid': token.uuid,
    ...sessionAgeAttributes(token),
  });
  try {
    await revokeSession(token.session_id);
  } catch (error: unknown) {
    logger.error('Could not end the other copies of a session', {
      error,
      'auth.session_id': token.session_id,
    });
  }
};

/** Ends a session that signed out, should its cookie come back. Redis being away stops no logout. */
const endCookieOfSession = async (token: JWT): Promise<void> => {
  if (token.session_id === undefined) return;
  try {
    await revokeSession(token.session_id);
  } catch (error: unknown) {
    logger.warn('Could not revoke a session that signed out', {
      error,
      'auth.session_id': token.session_id,
    });
  }
};

/**
 * Refreshes in flight, by refresh token. Requests that carry the same session share one call to
 * Cevi.DB, because the second use of a refresh token is refused. This covers one process, and
 * `shareRefreshAcrossReplicas` the other replicas. Two devices of one user hold different refresh
 * tokens, so neither ever receives the other's result.
 */
const inflightRefreshes = new Map<string, Promise<JWT | null | undefined>>();

async function refreshAccessToken(
  token: JWT,
  refreshToken: string,
  reason: RefreshReason,
): Promise<JWT | null | undefined> {
  // If a refresh is already in-flight for this session, wait for it
  const existing = inflightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  // Start the actual refresh and store the promise
  const refreshPromise = shareRefreshAcrossReplicas(refreshToken, async () => {
    const outcome = await doRefreshAccessToken(token, reason);
    refreshCounter.add(1, { outcome: outcomeOf(outcome), reason });
    return outcome;
  }).finally(() => {
    // Clean up after a short delay to handle near-simultaneous arrivals
    setTimeout(() => inflightRefreshes.delete(refreshToken), 1000);
  });

  inflightRefreshes.set(refreshToken, refreshPromise);
  return refreshPromise;
}

class TerminalRefreshError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TerminalRefreshError';
  }
}

/**
 * Refreshes the access token using the refresh token.
 * returns the new token with updated expiration and access token, `null` when Cevi.DB refused
 * the refresh token for good, which ends the session, and `undefined` when it could not be
 * reached and the session goes on as it is.
 */
async function doRefreshAccessToken(
  token: JWT,
  reason: RefreshReason,
): Promise<JWT | null | undefined> {
  try {
    logger.debug('Refreshing access token', {
      'auth.user_uuid': token.uuid,
      'hitobito.refresh_reason': reason,
    });

    const activeSpan = trace.getActiveSpan();
    if (activeSpan !== undefined) {
      activeSpan.setAttribute('hitobito.refresh_reason', reason);
    }

    // Cevi.DB refuses a refresh token once the access token issued for it was used, not when it
    // issued it, so an attempt that timed out after Cevi.DB answered can be repeated.
    const deadline = Date.now() + REFRESH_DEADLINE_MS;
    const url = `${HITOBITO_BASE_URL}/oauth/token`;
    const response = await withRetry(
      url,
      () =>
        fetchFromHitobito(
          url,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              client_id: CEVI_DB_CLIENT_ID,
              client_secret: CEVI_DB_CLIENT_SECRET,
              grant_type: 'refresh_token',
              refresh_token: token.refresh_token ?? '',
            }),
          },
          deadline,
        ),
      { deadline },
    );

    const responseText = await response.text();

    if (!response.ok) {
      const isTerminal =
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 429 &&
        response.status !== 408;

      if (isTerminal) {
        throw new TerminalRefreshError(responseText);
      }
      throw new Error(responseText);
    }

    let refreshedTokens: TokenResponse | undefined;
    try {
      refreshedTokens = JSON.parse(responseText) as TokenResponse;
    } catch {
      logger.error('The token refresh endpoint did not answer with JSON');
      throw new Error(
        `Invalid JSON response from token refresh endpoint: ${responseText.slice(0, 100)}...`,
      );
    }

    const expiresIn =
      typeof refreshedTokens.expires_in === 'number' ? refreshedTokens.expires_in : 3600;
    const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;

    // The groups only arrive with the profile. Without it the session still keeps the new
    // tokens: the profile fetch may have used the new access token, which makes Cevi.DB refuse
    // the old refresh token.
    const profileResponse = await fetchProfile(refreshedTokens.access_token, deadline).catch(
      (error: unknown) => {
        logger.warn('Could not fetch the profile after a token refresh', {
          'auth.user_uuid': token.uuid,
          error,
        });
        return { status: 0, body: undefined };
      },
    );

    if (typeof profileResponse.body === 'string') {
      const profile = JSON.parse(profileResponse.body) as HitobitoProfile;

      // The Payload user is stored before the session answers with the new groups. The admin
      // panel reads its groups from there, so a session that is ahead of it would be refused
      // what it was just told it may do.
      const isStored = await syncProfileToPayload(profile);

      const identity = TokenIdentitySchema.parse(token);

      return {
        ...token,
        access_token: refreshedTokens.access_token,
        // Fall back to old refresh token if new one is not returned
        refresh_token: refreshedTokens.refresh_token ?? token.refresh_token,
        expires_at: expiresAt,
        ...refreshedSession(token, refreshedTokens.refresh_token),
        // Update persisted user data synchronously from the token/profile data
        uuid: identity.uuid,
        cevi_db_uuid: identity.cevi_db_uuid,
        group_ids: profile.roles.map((role) => role.group_id),
        // Unchanged when the Payload user could not be stored, so the sync does not count as done.
        groups_synced_at: isStored ? Math.floor(Date.now() / 1000) : token.groups_synced_at,
        email: profile.email,
        name: formatUserFullName(profile.first_name + ' ' + profile.last_name, profile.nickname),
        nickname: profile.nickname,
        firstName: profile.first_name,
        lastName: profile.last_name,
      };
    } else {
      logger.error('Failed to refetch user profile after token refresh', {
        'auth.user_uuid': token.uuid,
        'http.status_code': profileResponse.status,
      });
      // If profile fetch fails, we still return the refreshed token but keep old user data (or maybe we should error?)
      // For now, let's just update the tokens
      return {
        ...token,
        access_token: refreshedTokens.access_token,
        refresh_token: refreshedTokens.refresh_token ?? token.refresh_token,
        expires_at: expiresAt,
        ...refreshedSession(token, refreshedTokens.refresh_token),
      };
    }
  } catch (error) {
    const isTerminal = error instanceof TerminalRefreshError;
    const activeSpan = trace.getActiveSpan();
    if (activeSpan !== undefined && error instanceof Error) {
      activeSpan.recordException(error);
      // Only the terminal case failed the request; a retryable one is retried on the next.
      if (isTerminal) {
        activeSpan.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      }
    }
    // Terminal means the refresh token is gone for good and the session ends here: worth an
    // error. A retryable failure is the network, and the next request tries again.
    logger[isTerminal ? 'error' : 'warn']('Error refreshing access token', {
      'auth.user_uuid': token.uuid,
      ...sessionAgeAttributes(token),
      'hitobito.refresh_reason': reason,
      'hitobito.refresh_terminal': isTerminal,
      error,
    });
    // A session that can no longer be refreshed would otherwise keep the groups it was issued
    // with for as long as its cookie lives. Cevi.DB staying unreachable is not a reason to sign
    // anybody out, so only the terminal case ends it.
    if (!isTerminal) return undefined;
    const isReused = isUsedUpElsewhere(token);
    if (isReused) await endCopiesOfSession(token);
    auditSessionEnd('session-ended', token, isReused ? 'reused' : 'refused');
    return SESSION_ENDED;
  }
}

/**
 * Tells Cevi.DB at sign-out that the session's tokens are no longer needed (RFC 7009), so its
 * refresh token cannot be used for the rest of its lifetime. Revoking the refresh token revokes
 * the access token issued with it. A failure keeps nobody signed in: Auth.js clears the cookie
 * either way, and the token runs out on its own.
 */
async function revokeRefreshToken(token: JWT): Promise<void> {
  const refreshToken = token.refresh_token;
  if (refreshToken === undefined || refreshToken === '') return;

  try {
    const response = await measureCeviDatabaseFetch(
      { channel: 'oauth', method: 'POST', route: '/oauth/revoke' },
      () =>
        fetch(
          `${HITOBITO_BASE_URL}/oauth/revoke`,
          withCeviDatabaseUserAgent({
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: CEVI_DB_CLIENT_ID,
              client_secret: CEVI_DB_CLIENT_SECRET,
              token: refreshToken,
              token_type_hint: 'refresh_token',
            }),
            cache: 'no-store',
          }),
        ),
    );
    if (response.ok) {
      logger.info('Revoked the Cevi.DB tokens of a signed out session', {
        'auth.user_uuid': token.uuid,
      });
    } else {
      logger.warn('Cevi.DB refused to revoke the tokens of a signed out session', {
        'auth.user_uuid': token.uuid,
        'http.status_code': response.status,
      });
    }
  } catch (error) {
    logger.warn('Could not revoke the Cevi.DB tokens of a signed out session', {
      'auth.user_uuid': token.uuid,
      error,
    });
  }
}

export const authOptions: NextAuthConfig = {
  providers: [
    {
      id: 'cevi-db',
      type: 'oauth',
      name: 'Cevi.DB',
      authorization: {
        url: `${HITOBITO_FORWARD_URL}/oauth/authorize`,
        params: {
          response_type: 'code',
          scope: 'with_roles',
        },
      },
      token: {
        url: `${HITOBITO_BASE_URL}/oauth/token`,
        params: {
          grant_type: 'authorization_code',
          scope: 'name',
        },
      },

      issuer: 'cevi-db',

      // PKCE alone protects the login (Cevi.DB enforces the verifier once a challenge was sent).
      // `state` additionally ties a callback to the attempt that started it, which the native app
      // handoff relies on to tell an app login from a later website login in the same browser.
      checks: ['pkce', 'state'],

      // This custom is used as soon as we would like to use a scope different from 'email'.
      // As Hitobito uses the 'X-Scopes' header to pass the scopes, and not the 'scope' parameter,
      userinfo: {
        async request({ tokens }: { tokens: { access_token: string } }): Promise<HitobitoProfile> {
          const { status, body } = await fetchProfile(tokens.access_token);
          if (body === undefined) throw new Error(`Cevi.DB refused the profile with ${status}`);
          return JSON.parse(body) as HitobitoProfile;
        },
      },

      clientId: CEVI_DB_CLIENT_ID,
      clientSecret: CEVI_DB_CLIENT_SECRET,

      // Auth.js exchanges the code for a token itself and would name its own library in
      // the User-Agent. Every other request to Cevi.DB carries ours, and is measured like ours.
      // The code can be redeemed once. After a broken connection a second attempt succeeds if the
      // first never reached Cevi.DB, and is refused with `invalid_grant` if it did. A timeout most
      // likely means that it did, so it is not retried.
      [customFetch]: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = input instanceof Request ? input.url : input.toString();
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        return withRetry(
          url,
          () =>
            measureCeviDatabaseFetch({ channel: 'oauth', method, route: routeTemplate(url) }, () =>
              fetch(input, withCeviDatabaseUserAgent(init)),
            ),
          { maxAttempts: 2, isRetryable: isConnectionError },
        );
      },
    },
  ],
  debug: false,
  logger: createAuthJsLogger(logger, noteCallbackError),
  session: {
    strategy: 'jwt',
    maxAge: CEVI_DB_REFRESH_TOKEN_LIFETIME,
  },

  events: {
    async signOut(message) {
      if (!('token' in message) || message.token === null) return;
      const { token } = message;
      auditSessionEnd('logout', token);
      // Only the answer to this request removes the cookie. When it is lost, the cookie that stays
      // behind must not register the device again, so the session ends before the release.
      await endCookieOfSession(token);
      await releasePushOfSigningOutDevice(token);
      await endAdminModeOfToken(token, 'logout');
      await revokeRefreshToken(token);
    },
  },

  callbacks: {
    // Everybody with a Cevi.DB login may use the app, except whom a full admin blocked. Before the
    // `jwt` callback, so a blocked login neither creates nor updates a user.
    async signIn({ profile }) {
      const ceviDatabaseId = Number(profile?.id);
      if (!(await isLoginBlocked(ceviDatabaseId))) return true;
      logger.info('Refused the login of a blocked person', {
        'hitobito.person_id': ceviDatabaseId,
      });
      return `/login?error=${USER_BLOCKED_ERROR}`;
    },

    // we need to expose the additional fields from the token
    // for the Payload CMS to be able to use them
    // warning: these fields are also exposed to the client
    // The session callback is called whenever a session is checked.
    // By default, only a subset of the token is returned for increased security.
    // Without admin mode the groups that need it are left out, see `admin-mode-groups.ts`.
    async session({ session, token }) {
      const identity = TokenIdentitySchema.parse(token);
      const memberGroupIds = token.group_ids ?? [];
      const adminSession = await findAdminSessionOfToken(token);

      session.user = {
        ...session.user,
        uuid: identity.uuid,
        cevi_db_uuid: identity.cevi_db_uuid,
        group_ids: getActingGroupIds(memberGroupIds, adminSession !== undefined),
        member_group_ids: memberGroupIds,
        ...(adminSession === undefined
          ? {}
          : { admin_mode_until: Math.floor(adminSession.expires / 1000) }),
        groups_synced_at: token.groups_synced_at,
        nickname: token.nickname,
        firstName: token.firstName,
        lastName: token.lastName,
      };

      return session;
    },

    // This callback is called whenever a JSON Web Token is created (i.e. at sign in) or updated (i.e whenever a session is accessed in the client).
    async jwt({ token, account, profile: _profile, trigger, session }): Promise<JWT | null> {
      // Initial sign in
      if (account && _profile) {
        const activeSpan = trace.getActiveSpan();
        if (activeSpan !== undefined) {
          activeSpan.setAttribute('hitobito.refresh_reason', 'authorization_code_exchange');
        }
        const profile = _profile as unknown as HitobitoProfile;

        const config = await import('@payload-config');
        const payload = await getPayload({ config: config.default });
        const payloadCMSUser = await saveAndFetchUserFromPayload(payload, profile);
        const sessionId = randomUUID();
        const groupIds = profile.roles.map((role) => role.group_id);
        const name = formatUserFullName(
          profile.first_name + ' ' + profile.last_name,
          profile.nickname,
        );
        const adminSessionId = await openAdminModeOfLogin(
          { userId: payloadCMSUser.id, userName: name, appSessionId: sessionId },
          groupIds,
        );

        return auditLogin({
          ...token,
          access_token: account.access_token,
          refresh_token: account.refresh_token,
          expires_at: account.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
          session_id: sessionId,
          ...(adminSessionId === undefined ? {} : { admin_session_id: adminSessionId }),
          refreshed_at: Math.floor(Date.now() / 1000),
          uuid: payloadCMSUser.id,
          cevi_db_uuid: payloadCMSUser.cevi_db_uuid ?? undefined, // the id of the user in the CeviDB as number
          group_ids: groupIds,
          groups_synced_at: Math.floor(Date.now() / 1000),
          email: profile.email,
          name,
          nickname: profile.nickname,
          firstName: profile.first_name,
          lastName: profile.last_name,
        });
      }

      // Ended by a sign out, after its owner reported the login, see `login/report`, or because a
      // full admin blocked the person
      if (
        (await isSessionRevoked(token.session_id, { isAskedAgain: await isDeviceSigningOut() })) ||
        (await isUserBlocked(token.cevi_db_uuid))
      ) {
        if (
          token.session_id !== undefined &&
          (await isFirstEndOfRevokedSession(token.session_id))
        ) {
          logger.info('Ending a revoked session', { ...sessionAgeAttributes(token) });
          void revokeRefreshToken(token);
        } else {
          logger.debug('A revoked session was sent again', { ...sessionAgeAttributes(token) });
        }
        return SESSION_ENDED;
      }
      if (token.session_id !== undefined) {
        trace.getActiveSpan()?.setAttribute('auth.session_id', token.session_id);
      }

      // "Admin-Sitzung beenden" in the admin panel posts a session update for it
      if (trigger === 'update' && isEndOfAdminModeAsked(session)) {
        await endAdminModeOfToken(token, 'ended');
        const withoutAdminMode = { ...token };
        delete withoutAdminMode.admin_session_id;
        return withoutAdminMode;
      }

      // Return previous token if the access token has not expired yet
      // buffer time of 10s
      const expiresAt =
        typeof token.expires_at === 'number' && !Number.isNaN(token.expires_at)
          ? token.expires_at
          : 0; // force refresh if invalid

      const hasRefreshToken = token.refresh_token !== undefined && token.refresh_token !== '';
      const isStillValid = expiresAt > 0 && Date.now() < expiresAt * 1000 - 10 * 1000;

      // The user asked for their current groups, e.g. right after being added to one in
      // Cevi.DB. The client posts a session update for that, and the answer is a refresh ahead
      // of time, because the groups only ever arrive with one.
      const isRequestedSync =
        trigger === 'update' && isStillValid && hasRefreshToken && !mustWaitForRequestedSync(token);

      if (isStillValid && !isRequestedSync) {
        reportSessionTokenKept();
        return token;
      }

      // Access token has expired, try to update it. Without a refresh token there is no way to
      // learn the user's current groups again, so the session ends instead of living on the
      // groups it has.
      if (token.refresh_token === undefined || token.refresh_token === '') {
        logger.info('Ending a session that has no refresh token', {
          'auth.user_uuid': token.uuid,
        });
        return SESSION_ENDED;
      }

      let reason: RefreshReason;
      if (isRequestedSync) {
        reason = 'user_requested';
      } else if (expiresAt === 0) {
        reason = 'missing_expires_at';
      } else if (Date.now() >= expiresAt * 1000) {
        reason = 'token_expired';
      } else {
        reason = 'token_approaching_expiry';
      }

      // Undefined when Cevi.DB could not be reached: every request waiting on this refresh
      // then goes on with the token it came with, not with the one of whoever started it.
      const outcome = await refreshAccessToken(token, token.refresh_token, reason);
      if (outcome === SESSION_ENDED) return SESSION_ENDED;
      const refreshed = outcome ?? token;
      if (isRequestedSync) {
        return { ...refreshed, sync_requested_at: Math.floor(Date.now() / 1000) };
      }
      if (refreshed === token) reportSessionTokenKept();
      return refreshed;
    },
  },

  pages: {
    // The login page of the app and the website; it sends a login from the admin panel on to
    // `/admin/login`.
    signIn: '/login',
    error: '/login',
  },
};
