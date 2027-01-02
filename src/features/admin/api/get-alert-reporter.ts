import { readAlertChatProcedure } from '@/features/admin/api/alert-procedures';
import { isFirstRead } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import {
  queueAuditEvent,
  recordFailOpen,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  describeFunktionen,
  getFunktionDirectory,
} from '@/features/payload-cms/payload-cms/utils/funktionen';
import {
  describeHofRoles,
  formatHofRoles,
  getHofDirectory,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { canHandleAlerts } from '@/lib/chat-admin-access';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import { MessageType } from '@/lib/prisma/enums';
import { appAuditActorOf } from '@/trpc/middleware/audit-personal-data';
import type { Locale } from '@/types/types';
import { getContactDisplayName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';
import { z } from 'zod';

const logger = createLogger('admin:alert-reporter');

/** Who raised an alert, as far as it helps whoever handles it. */
export interface AlertReporter {
  name: string;
  /** e.g. "AVP, Cevi Uster, Quartier 3", empty for somebody at no Hof */
  hof: string;
  /** e.g. "Ressortleitung Infrastruktur", empty for somebody without a function */
  funktion: string;
  /**
   * The mobile number they left for emergencies, null when they left none. Missing for somebody
   * who reads the alerts without handling them.
   */
  phoneNumber?: string | null;
}

/** The message that opens the chat of an alert holds who raised it. */
const alertMessageSchema = z.object({
  userUuid: z.string(),
  userName: z.string(),
  userNickname: z.string().nullish(),
});

const describePlace = async (
  user: { hofIds: string[]; avpHofIds: string[]; funktionIds: string[] },
  locale: Locale,
): Promise<Pick<AlertReporter, 'hof' | 'funktion'>> => {
  try {
    const payload = await getPayload({ config });
    const [hofDirectory, funktionDirectory] = await Promise.all([
      getHofDirectory(payload),
      getFunktionDirectory(payload, locale),
    ]);
    return {
      hof: formatHofRoles(describeHofRoles(user.hofIds, user.avpHofIds, hofDirectory)),
      funktion: describeFunktionen(user.funktionIds, funktionDirectory).join(', '),
    };
  } catch (error) {
    // the number to call back on is worth more than the Hof, and comes from another database
    logger.warn('Could not read the Hof and the function of the person who raised an alert', {
      error,
    });
    return { hof: '', funktion: '' };
  }
};

/** The entry of the audit log that says whose details, and whether their number, were shown. */
const recordReporterShown = async (
  reader: Parameters<typeof appAuditActorOf>[0],
  reporterId: string,
  withNumber: boolean,
): Promise<void> => {
  const actor = await appAuditActorOf(reader);
  const shown = `app/admin.getAlertReporter:${reporterId}:${String(withNumber)}`;
  if (!(await isFirstRead(actor.actorId, shown))) return;
  queueAuditEvent({
    ...actor,
    area: 'people',
    action: 'opened',
    entity: 'app/admin.getAlertReporter',
    targetId: reporterId,
    details: { fields: ['name', 'hof', 'funktion', ...(withNumber ? ['phoneNumber'] : [])] },
  });
};

/**
 * Who raised an alert: their name, Hof and function for everybody who reads the alerts, and the
 * number they left for emergencies for those alone who handle them, see `EMERGENCY_HANDLER_ROLES`.
 * Each is an entry of the audit log, once an hour per reader.
 */
export const getAlertReporter = readAlertChatProcedure.query(
  async ({ ctx, input }): Promise<AlertReporter | null> => {
    const raised = await ctx.prisma.message.findFirst({
      where: {
        chatId: input.chatId,
        type: MessageType.SYSTEM_MSG,
        contentVersions: {
          some: {
            payload: { path: ['system_msg_type'], equals: SYSTEM_MSG_TYPE_EMERGENCY_ALERT },
          },
        },
      },
      orderBy: { seq: 'asc' },
      select: {
        contentVersions: { orderBy: { revision: 'desc' }, take: 1, select: { payload: true } },
      },
    });
    const message = alertMessageSchema.safeParse(raised?.contentVersions[0]?.payload);
    if (!message.success) return null;

    const { userUuid, userName, userNickname } = message.data;
    const mayCallBack = canHandleAlerts(ctx.user);
    const [user, stored] = await Promise.all([
      ctx.prisma.user.findUnique({
        where: { uuid: userUuid },
        select: { hofIds: true, avpHofIds: true, funktionIds: true },
      }),
      mayCallBack
        ? ctx.prisma.emergencyPhoneNumber.findUnique({
            where: { userUuid },
            select: { phoneNumber: true },
          })
        : undefined,
    ]);

    await recordFailOpen('people', 'app/admin.getAlertReporter', () =>
      recordReporterShown(ctx.user, userUuid, mayCallBack),
    );
    return {
      name: getContactDisplayName({ name: userName, nickname: userNickname }),
      ...(user === null ? { hof: '', funktion: '' } : await describePlace(user, ctx.locale)),
      ...(mayCallBack && { phoneNumber: stored?.phoneNumber ?? null }),
    };
  },
);
