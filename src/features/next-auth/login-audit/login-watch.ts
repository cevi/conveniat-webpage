import { environmentVariables } from '@/config/environment-variables';
import type { SessionOwner } from '@/features/next-auth/login-audit/login-events';
import { loginDetailsOf, recordSessionEvent } from '@/features/next-auth/login-audit/login-events';
import type {
  AdminAlertReason,
  LoginFacts,
} from '@/features/next-auth/login-audit/login-notification-texts';
import {
  adminAlertFooter,
  adminAlertTexts,
  countryName,
  deviceWords,
  newLoginTexts,
  timeWords,
  unknownPlaceText,
} from '@/features/next-auth/login-audit/login-notification-texts';
import type { LoginOrigin } from '@/features/next-auth/login-audit/login-origin';
import {
  LOGIN_REPORT_PATH,
  createLoginReportToken,
} from '@/features/next-auth/login-audit/login-report-token';
import {
  Roles,
  getAdminPanelGroupIds,
  getRoleGroupIds,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { LoginDetails } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { networkOf } from '@/features/payload-cms/payload-cms/audit-log/request-origin';
import { sendTrackedEmail } from '@/features/payload-cms/payload-cms/utils/send-tracked-email';
import prisma from '@/lib/db/prisma';
import { redis } from '@/lib/db/redis';
import { PushNotificationKind } from '@/lib/prisma/enums';
import { findBlockedUserIds } from '@/lib/push/find-blocked-user-ids';
import { enqueuePushNotification } from '@/lib/push/push-queue';
import { defineCounter } from '@/lib/telemetry/metrics';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { Payload } from 'payload';

const logger = createLogger('login-audit');

/** A device and a place count as known for this long after a login from them. */
const SEEN_DAYS = 90;

/** At most this many notifications about their own logins reach a person per day. */
const NOTIFICATIONS_PER_PERSON_AND_DAY = 3;

/** At most this many alerts reach the full admins per day, whatever they are about. */
const ADMIN_ALERTS_PER_DAY = 10;

/** The hours of a login at night, in camp time: from 22:00 to 06:00. */
const NIGHT_STARTS_AT = 22;
const NIGHT_ENDS_AT = 6;

/** How a notification about a login reached somebody. */
type Delivery = 'push' | 'mail' | 'none' | 'capped' | 'failed';

const deliveries = defineCounter<{ recipient: 'owner' | 'admin'; delivery: Delivery }>({
  scope: 'login-audit',
  name: 'auth_login_notifications_total',
  description: 'Notifications about a login, to its owner or to a full admin, by how they went',
});

/** A login that just happened, with everything its entry and its notifications need. */
export interface WatchedLogin extends SessionOwner {
  /** the Cevi.DB groups of the person */
  groupIds: readonly number[];
  /** whether the login returns to the admin panel; a login in the app or on the website does not */
  isAdminPanelLogin: boolean;
  origin: LoginOrigin;
  at: Date;
  /** the language the person used the site in */
  locale: Locale;
}

/**
 * Whether a login is watched for new devices and places: a login into the admin panel by somebody
 * who may open it, by a role or by a single entry a full admin gave their group. Logins in the app
 * and on the website are only recorded.
 */
export const isWatched = ({
  groupIds,
  isAdminPanelLogin,
}: Pick<WatchedLogin, 'groupIds' | 'isAdminPanelLogin'>): boolean =>
  isAdminPanelLogin && getAdminPanelGroupIds().some((groupId) => groupIds.includes(groupId));

/**
 * The country counts only when both logins have one: an image without the GeoIP database must not
 * make every login look like a new place.
 */
const isSameDevice = (seen: LoginDetails, origin: LoginOrigin): boolean =>
  seen.browser === origin.browser &&
  seen.os === origin.os &&
  (seen.country === undefined || origin.country === undefined || seen.country === origin.country);

/**
 * Whether the person logged into the admin panel with the same browser and system from the same
 * country within `SEEN_DAYS`. Only watched logins count, and none of a reported session: a login
 * in the app says nothing about who opens the admin panel. Somebody without any watched entry is not new: that is the baseline,
 * and otherwise every admin would be told about their first login after the release. Somebody
 * whose last one is older than `SEEN_DAYS` hears of the next one.
 */
export const isNewDeviceOrPlace = async (userId: string, origin: LoginOrigin): Promise<boolean> => {
  const [earlier, reports] = await Promise.all([
    prisma.auditEvent.findMany({
      where: { actorId: userId, area: 'login', action: 'login' },
      select: { details: true, createdAt: true, targetId: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    }),
    prisma.auditEvent.findMany({
      where: { actorId: userId, area: 'login', action: 'login-reported' },
      select: { targetId: true },
      take: 500,
    }),
  ]);
  // a login its owner reported was somebody else: their device is no reason to stay silent
  const reportedSessions = new Set(reports.map(({ targetId }) => targetId));
  const watched = earlier.flatMap(({ details, createdAt, targetId }) => {
    const login = (details as { login?: LoginDetails }).login;
    if (login?.isNew === undefined || reportedSessions.has(targetId)) return [];
    return [{ login, createdAt }];
  });
  if (watched.length === 0) return false;
  const seenSince = new Date(Date.now() - SEEN_DAYS * 24 * 60 * 60 * 1000);
  return !watched.some(
    ({ login, createdAt }) => createdAt >= seenSince && isSameDevice(login, origin),
  );
};

const zurichHour = (date: Date): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'Europe/Zurich',
    })
      .formatToParts(date)
      .find((part) => part.type === 'hour')?.value,
  );

const zurichDay = (date: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(date);

/** Why the full admins hear of a login from a new device or place, if they do. */
export const adminAlertReasons = ({ at, origin }: WatchedLogin): AdminAlertReason[] => {
  const hour = zurichHour(at);
  return [
    ...(hour >= NIGHT_STARTS_AT || hour < NIGHT_ENDS_AT ? (['night'] as const) : []),
    // an unknown country is not abroad: without the database every login would be
    ...(origin.country !== undefined && origin.country !== 'CH' ? (['abroad'] as const) : []),
  ];
};

/** Claims one of a limited number of sends per day; a Redis that cannot answer refuses. */
const claimDailySend = async (key: string, limit: number): Promise<boolean> => {
  const dayKey = `${key}:${zurichDay(new Date())}`;
  try {
    const [[, count] = []] =
      (await redis
        .multi()
        .incr(dayKey)
        .expire(dayKey, 2 * 24 * 60 * 60)
        .exec()) ?? [];
    return Number(count) <= limit;
  } catch (error: unknown) {
    logger.warn('Could not count the notifications about logins, none is sent', { error });
    return false;
  }
};

/** What a notice, a mail and the report page say about a login; an unknown place gets a text. */
export const loginFactsOf = (
  { origin, at }: Pick<WatchedLogin, 'origin' | 'at'>,
  locale: Locale,
): LoginFacts => {
  const country = origin.country === undefined ? undefined : countryName(origin.country, locale);
  const place = [origin.city, country].filter((part) => part !== undefined).join(', ');
  return {
    site: new URL(environmentVariables.APP_HOST_URL).host,
    place: place === '' ? unknownPlaceText[locale] : place,
    device: deviceWords(origin.browser, origin.os, locale),
    time: timeWords(at, locale),
    ...(origin.ip === undefined ? {} : { address: origin.ip }),
  };
};

interface Message {
  title: string;
  body: string;
  /** the mail, without the link, which follows on a line of its own */
  mail: string;
  /** a path of this site */
  path: string;
  /** the full address the mail names, which its stored copy replaces with the network */
  address?: string;
}

/**
 * Sends a message to the devices of one person, or a mail if none of them takes pushes. Neither
 * goes through the queue of background mail: they are rare, and they matter now.
 */
const deliver = async (
  payload: Payload,
  userId: string,
  message: Message,
): Promise<Exclude<Delivery, 'capped'>> => {
  const { people } = await enqueuePushNotification({
    kind: PushNotificationKind.SYSTEM,
    offSwitch: 'none',
    recipientUserIds: [userId],
    title: message.title,
    body: message.body,
    url: message.path,
  });
  if (people > 0) return 'push';

  const user = await payload.findByID({
    collection: 'users',
    id: userId,
    depth: 0,
    select: { email: true },
  });
  if (user.email === '') return 'none';
  const { success, outgoingEmailId } = await sendTrackedEmail(payload, {
    to: user.email,
    subject: message.title,
    text: `${message.mail}\n${environmentVariables.APP_HOST_URL}${message.path}\n`,
  });
  if (message.address !== undefined) {
    await forgetAddressInStoredMail(payload, outgoingEmailId, message.address).catch(
      (error: unknown) => {
        // the mail went out; only its stored copy still names the full address
        logger.error('Could not remove the address from a sent login mail', {
          error,
          'outgoing_email.id': outgoingEmailId,
        });
      },
    );
  }
  return success ? 'mail' : 'failed';
};

/**
 * Replaces the full address in the stored copy of a sent mail with its network. The mail itself
 * names the address; the list of sent mails keeps what the audit log keeps for two years, because
 * the full address is deleted after 90 days and the copy would otherwise outlive it.
 */
const forgetAddressInStoredMail = async (
  payload: Payload,
  outgoingEmailId: string,
  address: string,
): Promise<void> => {
  const stored = await payload.findByID({
    collection: 'outgoing-emails',
    id: outgoingEmailId,
    depth: 0,
    select: { html: true, text: true },
  });
  const network = networkOf(address);
  await payload.update({
    collection: 'outgoing-emails',
    id: outgoingEmailId,
    data: {
      ...(typeof stored.html === 'string' && { html: stored.html.replaceAll(address, network) }),
      ...(typeof stored.text === 'string' && { text: stored.text.replaceAll(address, network) }),
    },
  });
};

const deliverCounted = async (
  payload: Payload,
  recipient: 'owner' | 'admin',
  userId: string,
  message: Message,
): Promise<void> => {
  const delivery = await deliver(payload, userId, message).catch((error: unknown) => {
    logger.error('Could not send a notification about a login', { error, 'user.id': userId });
    return 'failed' as const;
  });
  deliveries.add(1, { recipient, delivery });
};

/** The entries of one session in the audit log of the admin panel. */
export const sessionAuditPath = (sessionId: string): string =>
  `/admin/audit-log?${new URLSearchParams({ target: sessionId }).toString()}`;

/**
 * Tells every full admin, but the person the login is about, of a login. Capped per day for all
 * alerts together, so that a fault cannot flood the mail server.
 */
export const alertFullAdmins = async (
  payload: Payload,
  login: Pick<WatchedLogin, 'userId' | 'userName' | 'sessionId' | 'origin' | 'at'>,
  reasons: AdminAlertReason[],
): Promise<void> => {
  const groupIds = getRoleGroupIds(Roles.FullAdmin);
  if (groupIds.length === 0) return;
  // reports count apart, so that alerts about logins at night cannot use up the room for them
  const capKey = reasons.includes('reported')
    ? 'login-watch:report-alerts'
    : 'login-watch:admin-alerts';
  if (!(await claimDailySend(capKey, ADMIN_ALERTS_PER_DAY))) {
    deliveries.add(1, { recipient: 'admin', delivery: 'capped' });
    logger.warn('The daily alerts about logins are used up', { 'user.id': login.userId });
    return;
  }
  // without a device they would get the mail
  const blocked = await findBlockedUserIds(payload);
  const { docs: admins } = await payload.find({
    collection: 'users',
    where: { 'groups.id': { in: groupIds }, id: { not_equals: login.userId } },
    depth: 0,
    pagination: false,
    select: { email: true },
  });
  const locale: Locale = 'de';
  const texts = adminAlertTexts[locale];
  const facts = loginFactsOf(login, locale);
  const body = texts.body(login.userName, facts);
  const message: Message = {
    title: texts.title(reasons),
    body,
    mail: `${body}\n\n${adminAlertFooter[locale]}\n`,
    path: sessionAuditPath(login.sessionId),
    ...(facts.address === undefined ? {} : { address: facts.address }),
  };
  for (const { id } of admins) {
    if (!blocked.has(id)) await deliverCounted(payload, 'admin', id, message);
  }
};

/**
 * Records a login, and for somebody watched tells them, when the device or the place is new, and
 * the full admins as well when it is at night or from abroad. Runs after the login was answered;
 * nothing in here may throw.
 */
export const recordLogin = async (payload: Payload, login: WatchedLogin): Promise<void> => {
  try {
    const watched = isWatched(login);
    const isNew = watched && (await isNewDeviceOrPlace(login.userId, login.origin));
    const eventId = await recordSessionEvent(
      'login',
      login,
      {
        ...loginDetailsOf(login.origin),
        ...(watched ? { isNew } : {}),
      },
      login.origin.ip,
    );
    if (!isNew || eventId === undefined) return;

    logger.info('A login of somebody watched came from a new device or place', {
      'user.id': login.userId,
      'auth.session_id': login.sessionId,
      'audit.event_id': eventId,
    });
    const path = `${LOGIN_REPORT_PATH}?t=${createLoginReportToken(eventId, login.at)}`;
    if (
      await claimDailySend(`login-watch:notified:${login.userId}`, NOTIFICATIONS_PER_PERSON_AND_DAY)
    ) {
      const facts = loginFactsOf(login, login.locale);
      const texts = newLoginTexts[login.locale];
      await deliverCounted(payload, 'owner', login.userId, {
        title: texts.title(facts),
        body: texts.body(facts),
        mail: texts.mail(facts),
        ...(facts.address === undefined ? {} : { address: facts.address }),
        path,
      });
    } else {
      deliveries.add(1, { recipient: 'owner', delivery: 'capped' });
    }

    const reasons = adminAlertReasons(login);
    if (reasons.length > 0) await alertFullAdmins(payload, login, reasons);
  } catch (error: unknown) {
    logger.error('Could not record or announce a login', {
      error,
      'user.id': login.userId,
      'auth.session_id': login.sessionId,
    });
  }
};
