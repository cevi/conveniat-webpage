import { withAdminPanelRights } from '@/features/payload-cms/payload-cms/access-rules/admin-rights-lifetime';
import {
  EMERGENCY_HANDLER_ROLES,
  EMERGENCY_READER_ROLES,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { canHandleAlerts, canOverseeAllChats } from '@/lib/chat-admin-access';
import { ChatType } from '@/lib/prisma/enums';
import { type Context, requireRoles, trpcBaseProcedure } from '@/trpc/init';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('admin:router');

type SignedInContext = Pick<Context, 'prisma'> & {
  user: { uuid: string; group_ids?: number[] };
};

/** Refuses a call about a chat that is not there, or that the caller may not reach. */
const assertReachableChat = async (
  { prisma, user }: SignedInContext,
  chatId: string,
  path: string,
  mayReach: (type: ChatType) => boolean,
): Promise<void> => {
  const chat = await prisma.chat.findUnique({ where: { uuid: chatId }, select: { type: true } });
  if (!chat) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chat not found' });
  if (mayReach(chat.type)) return;
  logger.warn('Admin chat access rejected: the caller has no right to this type of chat', {
    'chat.id': chatId,
    'chat.type': chat.type,
    'user.id': user.uuid,
    'trpc.path': path,
  });
  throw new TRPCError({ code: 'FORBIDDEN' });
};

const isAlert = (type: ChatType): boolean => type === ChatType.EMERGENCY;

const chatInput = z.object({ chatId: z.uuid() });

/** For the list of the emergency alerts, see `EMERGENCY_READER_ROLES`. */
export const alertReaderProcedure = trpcBaseProcedure.use(requireRoles(EMERGENCY_READER_ROLES));

/** For what only somebody who handles alerts needs, see `EMERGENCY_HANDLER_ROLES`. */
export const alertHandlerProcedure = trpcBaseProcedure.use(requireRoles(EMERGENCY_HANDLER_ROLES));

/** For what reads one alert. A private chat is read through `openPrivateChat`. */
export const readAlertChatProcedure = alertReaderProcedure
  .input(chatInput)
  .use(async ({ ctx, input, path, next }) => {
    await assertReachableChat(ctx, input.chatId, path, isAlert);
    return next({ ctx });
  });

/** For everything that leaves a trace in an alert: an answer, a read mark, a new member. */
export const handleAlertChatProcedure = alertHandlerProcedure
  .input(chatInput)
  .use(async ({ ctx, input, path, next }) => {
    await assertReachableChat(ctx, input.chatId, path, isAlert);
    return next({ ctx });
  });

/**
 * For what changes a chat without showing its messages: the chat oversight reaches every chat,
 * whoever handles alerts the alerts. The oversight belongs to the admin panel and ends with its
 * rights, see `admin-rights-lifetime.ts`; handling alerts belongs to the app.
 */
export const chatSettingsProcedure = trpcBaseProcedure
  .input(chatInput)
  .use(async ({ ctx, input, path, next }) => {
    const { user } = ctx;
    const overseesAll = canOverseeAllChats(
      withAdminPanelRights(user, Math.floor(Date.now() / 1000)),
    );
    const handlesAlerts = canHandleAlerts(user);
    if (!overseesAll && !handlesAlerts) throw new TRPCError({ code: 'FORBIDDEN' });
    await assertReachableChat(
      ctx,
      input.chatId,
      path,
      (type) => overseesAll || (handlesAlerts && isAlert(type)),
    );
    return next({ ctx });
  });
