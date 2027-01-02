import { readAlertChatProcedure } from '@/features/admin/api/alert-procedures';
import {
  describeFunktionen,
  getFunktionDirectory,
} from '@/features/payload-cms/payload-cms/utils/funktionen';
import {
  describeHofRoles,
  formatHofRoles,
  getHofDirectory,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { findHofAdministrators } from '@/features/payload-cms/payload-cms/utils/wristband-people';
import { canHandleAlerts } from '@/lib/chat-admin-access';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import { MessageType } from '@/lib/prisma/enums';
import type { Locale, PrismaClientOrTransaction } from '@/types/types';
import { accountLanguageOf } from '@/utils/account-language';
import { getContactDisplayName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';
import { z } from 'zod';

const logger = createLogger('admin:alert-reporter');

/** An AVP of the Hof of whoever raised an alert. */
export interface AlertHofAvp {
  userId: string;
  fullName: string;
  nickname: string | null;
  /** whether they read the chat of the alert already */
  isInChat: boolean;
}

/** A Hof of whoever raised an alert, with the people to reach there. */
export interface AlertHof {
  id: string;
  name: string;
  /** with its Quartier, and "AVP" in front for somebody who is its AVP */
  label: string;
  /** its AVPs the app knows, without whoever raised the alert */
  avps: AlertHofAvp[];
}

/** Who raised an alert, as far as it helps whoever handles it. */
export interface AlertReporter {
  name: string;
  /** all `hoefe` in one line, which pages opened before the last release show; empty at no Hof */
  hof: string;
  hoefe: AlertHof[];
  /** e.g. "Ressortleitung Infrastruktur", empty for somebody without a function */
  funktion: string;
  /** the language of their account, missing when not known */
  language?: Locale | undefined;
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

interface Reporter {
  userUuid: string;
  hofIds: string[];
  avpHofIds: string[];
  funktionIds: string[];
}

const describePlace = async (
  reporter: Reporter,
  chatId: string,
  { prisma, locale }: { prisma: PrismaClientOrTransaction; locale: Locale },
): Promise<Pick<AlertReporter, 'hof' | 'hoefe' | 'funktion'>> => {
  try {
    const payload = await getPayload({ config });
    const [hofDirectory, funktionDirectory, administrators] = await Promise.all([
      getHofDirectory(payload),
      getFunktionDirectory(payload, locale),
      Promise.all(
        reporter.hofIds.map(
          async (hofId) => [hofId, await findHofAdministrators(payload, hofId)] as const,
        ),
      ),
    ]);
    const memberships = await prisma.chatMembership.findMany({
      where: {
        chatId,
        userId: { in: administrators.flatMap(([, avps]) => avps.map((avp) => avp.userId)) },
      },
      select: { userId: true },
    });
    const memberIds = new Set(memberships.map(({ userId }) => userId));

    const avpHofIds = [
      ...reporter.avpHofIds,
      ...administrators
        .filter(([, avps]) => avps.some((avp) => avp.userId === reporter.userUuid))
        .map(([hofId]) => hofId),
    ];
    return {
      hof: formatHofRoles(describeHofRoles(reporter.hofIds, avpHofIds, hofDirectory)),
      hoefe: administrators.flatMap(([id, avps]) => {
        const hof = hofDirectory.get(id);
        if (hof === undefined) return [];
        return [
          {
            id,
            name: hof.name,
            label: formatHofRoles(describeHofRoles([id], avpHofIds, hofDirectory)),
            avps: avps
              .filter((avp) => avp.userId !== reporter.userUuid)
              .map((avp) => ({ ...avp, isInChat: memberIds.has(avp.userId) })),
          },
        ];
      }),
      funktion: describeFunktionen(reporter.funktionIds, funktionDirectory).join(', '),
    };
  } catch (error) {
    // the number to call back on is worth more than the Hof, and comes from another database
    logger.warn('Could not read the Hof and the function of the person who raised an alert', {
      error,
    });
    return { hof: '', hoefe: [], funktion: '' };
  }
};

/**
 * Who raised an alert: their name, Hof with its AVPs and function for everybody who reads the alerts, and the
 * number they left for emergencies for those alone who handle them, see `EMERGENCY_HANDLER_ROLES`.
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
        select: { hofIds: true, avpHofIds: true, funktionIds: true, locale: true },
      }),
      mayCallBack
        ? ctx.prisma.emergencyPhoneNumber.findUnique({
            where: { userUuid },
            select: { phoneNumber: true },
          })
        : undefined,
    ]);

    return {
      name: getContactDisplayName({ name: userName, nickname: userNickname }),
      ...(user === null
        ? { hof: '', hoefe: [], funktion: '' }
        : await describePlace({ ...user, userUuid }, input.chatId, ctx)),
      language: accountLanguageOf(user?.locale),
      ...(mayCallBack && { phoneNumber: stored?.phoneNumber ?? null }),
    };
  },
);
