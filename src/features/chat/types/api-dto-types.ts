import type { ChatMembershipPermission, ChatType, MessageEventType } from '@/lib/prisma/enums';
import { type ChatStatus } from '@/lib/prisma/enums';

import type { StaticTranslationString } from '@/types/types';

/** What a preview stands for when it is not the message's own text; the chat list draws its icon. */
export type MessagePreviewIcon = 'image' | 'location' | 'emergency';

export interface PreviewMessage {
  id: string;
  senderId: string; // 'system' for system messages
  /** Missing for system messages, and in chat lists persisted before this field existed. */
  senderName?: string | undefined;
  messagePreview: string | StaticTranslationString;
  /**
   * The icon in front of the preview. Missing for plain text, and in chat lists persisted
   * before this field existed, whose previews still carry an emoji instead.
   */
  messagePreviewIcon?: MessagePreviewIcon | undefined;
  createdAt: Date;
  status: MessageEventType;
}

/** What the admin panel shows of an emergency alert before its chat is open. */
export interface AlertSummary {
  raisedAt: Date;
  raisedBy: string | undefined;
  /** The answer to the first question of the alert, missing until it is given. */
  answer: string | undefined;
  /** Missing when the phone gave no position. */
  location: { latitude: number; longitude: number } | undefined;
}

export interface ChatWithMessagePreview {
  id: string;
  /**
   * The post of a private forum conversation, whose page shows it; set for those only, and
   * missing in caches from before conversations
   */
  forumPostId?: string | undefined;
  name: string;
  description?: string | null | undefined;
  status: ChatStatus;
  chatType: ChatType;
  caseNumber?: string | undefined;
  lastMessage?: PreviewMessage | undefined;
  lastUpdate: Date;
  /**
   * The `seq` of the chat's last message, and the count of the changes that do not give a
   * message a new position, see `Chat.lastMessageSeq` and `Chat.contentChangeSeq`. A client
   * reconnecting after a gap compares both with what its cached list holds, and refetches or
   * appends the chat's messages only when one of them moved, see #2794. Optional because chat
   * lists persisted before these fields existed are restored without them.
   */
  lastMessageSeq?: number;
  contentChangeSeq?: number;
  unreadCount: number;
  messageCount: number;
  /**
   * Whether the chat has so many members that its unread count is capped at 1. Optional
   * because chat lists persisted before this field existed are restored without it.
   */
  isLarge?: boolean;
  userChatPermission: ChatMembershipPermission;
  /**
   * Whether the chat sits in the pinned group at the top of the list: pinned for everyone
   * (announcement channels, from the CMS) or by the user. Optional because chat lists
   * persisted before this field existed are restored without it.
   */
  isPinned?: boolean;
  /** Pinned for everyone from the CMS; the user cannot unpin it. Optional for old caches. */
  isPinnedForEveryone?: boolean;
  /** Pinned by the user themselves, see `pinChat`. Optional for old caches. */
  isPinnedByMe?: boolean;
  /** Muted by the user, so it sends them no push, see `muteChat`. Optional for old caches. */
  isMuted?: boolean;
  /**
   * Marked unread by the user, see `markChatUnread`; already counted in `unreadCount`.
   * Optional for old caches.
   */
  isMarkedUnread?: boolean;
  /** Optional because chat lists persisted before this field existed are restored without it. */
  isArchived?: boolean;
  /**
   * The other person of a one-to-one chat, for their avatar; missing in other chats and in
   * caches from before.
   */
  partner?: { userId: string; pictureUrl?: string | undefined } | undefined;
  /**
   * Set for an emergency alert in the admin panel; missing in other chats and in chat lists
   * persisted before this field existed.
   */
  alert?: AlertSummary | undefined;
}
