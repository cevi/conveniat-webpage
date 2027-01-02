import { ChatCapability, ChatType, MessageEventType } from '@/lib/prisma/enums';

export const SYSTEM_SENDER_ID = 'system';

export const CHAT_CAPABILITY_CAN_SEND_MESSAGES = ChatCapability.CAN_SEND_MESSAGES;
export const CHAT_CAPABILITY_PICTURE_UPLOAD = ChatCapability.PICTURE_UPLOAD;

/**
 * The chats an admin can switch the automatic translation on for. An announcement is written in
 * every language already, and the forum hides single posts, which a translation must not leak.
 */
export const TRANSLATABLE_CHAT_TYPES: ChatType[] = [
  ChatType.ONE_TO_ONE,
  ChatType.GROUP,
  ChatType.COURSE_GROUP,
  ChatType.EMERGENCY,
];

export const SYSTEM_MSG_TYPE_EMERGENCY_ALERT = 'emergency_alert';

/**
 * Why the client opens a realtime stream, sent as its `reason` query parameter so the
 * server can count reconnects by cause. A rising share of `watchdog` means streams die
 * silently.
 */
export const REALTIME_OPEN_REASONS = [
  'open',
  'url_changed',
  'watchdog',
  'wake',
  'error',
  'manual',
] as const;
export type RealtimeOpenReason = (typeof REALTIME_OPEN_REASONS)[number];

export const USER_RELEVANT_MESSAGE_EVENTS: MessageEventType[] = [
  MessageEventType.STORED, // show one tick
  MessageEventType.RECEIVED, // show two ticks
  MessageEventType.READ, // show two green ticks
];

export const getStatusFromMessageEvents = (
  messageEvents: Array<{ type: MessageEventType }>,
): MessageEventType => {
  if (messageEvents.some((event) => event.type === MessageEventType.READ)) {
    return MessageEventType.READ;
  }

  if (messageEvents.some((event) => event.type === MessageEventType.RECEIVED)) {
    return MessageEventType.RECEIVED;
  }

  if (messageEvents.some((event) => event.type === MessageEventType.STORED)) {
    return MessageEventType.STORED;
  }

  return MessageEventType.CREATED;
};

export const LARGE_CHAT_THRESHOLD = 128;

export const CHAT_PAGE_SIZE = 25;

/**
 * Whether a chat is archived. Archived chats stay readable, but nobody writes in them any more.
 */
export const isChatArchived = (chat: { archivedAt: Date | null }): boolean => {
  return chat.archivedAt !== null && chat.archivedAt <= new Date();
};
