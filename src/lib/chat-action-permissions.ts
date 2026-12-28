import { ChatMembershipPermission, ChatStatus, ChatType } from '@/lib/prisma/enums';

/**
 * What a member may do with a chat as a whole. The server decides with these rules and the app
 * offers its actions by them, so a button never leads to a refusal.
 */

const CLOSING_PERMISSIONS: ReadonlySet<string> = new Set([
  ChatMembershipPermission.OWNER,
  ChatMembershipPermission.ADMIN,
]);

/**
 * Whether messages in a chat of this type must reach every member, whatever they muted or hid:
 * somebody there waits for help.
 */
export const isHelpChatType = (chatType: string): boolean =>
  chatType === ChatType.EMERGENCY || chatType === ChatType.SUPPORT_GROUP;

/**
 * Whether a member may take the chat out of their own list. An open help chat stays until its
 * case is closed, announcements stay always, and a forum topic is in no chat list.
 */
export const canHideChat = ({
  chatType,
  status,
  isArchived,
}: {
  chatType: string;
  status: string;
  /** missing in chat lists persisted before the field existed, which reads as not archived */
  isArchived?: boolean | undefined;
}): boolean => {
  if (chatType === ChatType.ANNOUNCEMENT || chatType === ChatType.FORUM) return false;
  return !isHelpChatType(chatType) || status !== ChatStatus.OPEN || isArchived === true;
};

/** Whether nobody writes in the chat any more, closed by its members or from the admin panel. */
const isClosedForEveryone = ({
  status,
  isArchived,
}: {
  status?: ChatStatus | undefined;
  isArchived?: boolean | undefined;
}): boolean => isArchived === true || status === ChatStatus.CLOSED;

/**
 * Whether a member may close the chat for everyone. Only a group: a private chat is not one
 * side's to end, and every other type is closed by what it belongs to.
 */
export const canCloseChatForEveryone = ({
  chatType,
  status,
  isArchived,
  userChatPermission,
}: {
  chatType: string;
  status?: ChatStatus | undefined;
  isArchived?: boolean | undefined;
  userChatPermission: string;
}): boolean =>
  chatType === ChatType.GROUP &&
  !isClosedForEveryone({ status, isArchived }) &&
  CLOSING_PERMISSIONS.has(userChatPermission);

/** Whether a member may leave the chat. Only an open group; membership elsewhere is managed. */
export const canLeaveChat = ({
  chatType,
  status,
  isArchived,
}: {
  chatType: string;
  status?: ChatStatus | undefined;
  isArchived?: boolean | undefined;
}): boolean => chatType === ChatType.GROUP && !isClosedForEveryone({ status, isArchived });
