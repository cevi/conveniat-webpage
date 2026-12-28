import {
  CHAT_OVERSIGHT_ROLES,
  EMERGENCY_HANDLER_ROLES,
  EMERGENCY_READER_ROLES,
  hasAccessToThisUser,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { PrismaClient } from '@/lib/prisma/client';
import { ChatType } from '@/lib/prisma/enums';

/** The session user, as far as the roles need it. */
interface SessionUser {
  group_ids?: number[];
}

/**
 * The chats that only `openPrivateChat` shows to somebody who is not a member: those between
 * participants, and the closed support chats, which nobody works on.
 */
export const PRIVATE_CHAT_TYPES: ChatType[] = [
  ChatType.ONE_TO_ONE,
  ChatType.GROUP,
  ChatType.COURSE_GROUP,
  ChatType.FORUM_CONVERSATION,
  ChatType.SUPPORT_GROUP,
];

/** Whether the user may manage every chat without reading it, see `CHAT_OVERSIGHT_ROLES`. */
export const canOverseeAllChats = (user: SessionUser): boolean =>
  hasAccessToThisUser({ user, requiredRoles: CHAT_OVERSIGHT_ROLES });

/** Whether the user reads the emergency alerts, see `EMERGENCY_READER_ROLES`. */
export const canReadAlerts = (user: SessionUser): boolean =>
  hasAccessToThisUser({ user, requiredRoles: EMERGENCY_READER_ROLES });

/** Whether the user answers and closes the emergency alerts, see `EMERGENCY_HANDLER_ROLES`. */
export const canHandleAlerts = (user: SessionUser): boolean =>
  hasAccessToThisUser({ user, requiredRoles: EMERGENCY_HANDLER_ROLES });

/** A chat never changes its type, so the answer for a chat that exists holds for good. */
const alertChatCache = new Map<string, boolean>();
const ALERT_CHAT_CACHE_LIMIT = 10_000;

/**
 * Whether the chat is an emergency alert. Asked for every event on the realtime `all` channel,
 * hence the cache; a chat that does not exist is not one, and is asked again.
 */
export const isAlertChat = async (
  prisma: Pick<PrismaClient, 'chat'>,
  chatId: string,
): Promise<boolean> => {
  const cached = alertChatCache.get(chatId);
  if (cached !== undefined) return cached;

  const chat = await prisma.chat.findUnique({ where: { uuid: chatId }, select: { type: true } });
  if (!chat) return false;

  const isAlert = chat.type === ChatType.EMERGENCY;
  if (alertChatCache.size >= ALERT_CHAT_CACHE_LIMIT) alertChatCache.clear();
  alertChatCache.set(chatId, isAlert);
  return isAlert;
};

/**
 * Whether the user may read this chat without being a member of it: the alert readers the
 * emergency alerts, nobody any other. A participant is answered without a query.
 */
export const canReadChatAsAdmin = async (
  prisma: Pick<PrismaClient, 'chat'>,
  user: SessionUser,
  chatId: string,
): Promise<boolean> => canReadAlerts(user) && (await isAlertChat(prisma, chatId));
