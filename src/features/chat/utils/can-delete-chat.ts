import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';

const DELETING_PERMISSIONS = new Set<ChatMembershipPermission>([
  ChatMembershipPermission.OWNER,
  ChatMembershipPermission.ADMIN,
]);

/**
 * Whether deleting the chat ends it for all of its members. An archived or emergency chat only
 * leaves the user's own list. Mirrors `archiveChat` on the server.
 */
export const isDeletedForEveryone = (
  chat: Pick<ChatWithMessagePreview, 'isArchived'> & { chatType: string },
): boolean => chat.isArchived !== true && chat.chatType !== ChatType.EMERGENCY;

/**
 * Whether the user may delete a chat from the list: an archived or emergency chat from their
 * own view, any other one, for everyone, as its owner or admin. Never an announcement
 * channel. Mirrors `canUserArchiveChat` on the server.
 */
export const canDeleteChat = (
  chat: Pick<ChatWithMessagePreview, 'chatType' | 'isArchived' | 'userChatPermission'>,
): boolean =>
  chat.chatType !== ChatType.ANNOUNCEMENT &&
  (!isDeletedForEveryone(chat) || DELETING_PERMISSIONS.has(chat.userChatPermission));
