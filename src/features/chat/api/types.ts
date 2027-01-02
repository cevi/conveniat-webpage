import type { ForumOpenFlags, ForumRemovalInfo } from '@/lib/forum-shared';
import type { ChatMembershipPermission, MessageEventType } from '@/lib/prisma/enums';
import { type ChatStatus } from '@/lib/prisma/enums';
import type { Locale } from '@/types/types';
import type { JsonArray, JsonObject } from '@prisma/client/runtime/client';

/** Who replied in a thread and when last, for the chip under its message. */
export interface ThreadSummary {
  lastReplyAt: Date;
  /** The people with the latest reply first, at most three. */
  repliers: { id: string; name: string; pictureUrl?: string | undefined }[];
  /** How many people replied in all, of whom `repliers` names the first. */
  replierCount: number;
}

export interface ChatMessage {
  id: string;
  createdAt: Date;
  messagePayload: string | number | boolean | JsonObject | JsonArray;
  senderId: string | undefined;
  senderName?: string | undefined;
  /**
   * The sender's profile picture from Cevi.DB, so a bubble, a thread or a thread summary shows
   * it without looking the sender up among the chat's members. Missing without one, on a
   * message of the realtime stream from before it carried one, and in caches persisted before
   * it was sent.
   */
  senderPictureUrl?: string | undefined;
  status: MessageEventType;
  type: string;
  replyCount?: number | undefined;
  parentId?: string | undefined;
  hasUnreadReplies?: boolean | undefined;
  /**
   * Who replied and when last, on a message with replies. Missing on one without, from the
   * realtime stream, and in caches persisted before it existed.
   */
  threadSummary?: ThreadSummary | undefined;
  /**
   * When the sender deleted the message for everyone. A deleted message comes without its
   * content and its reactions. Missing on one that stands, and in caches from before.
   */
  deletedAt?: Date | undefined;
  /** The message this one quotes was deleted, and the quote lost its snippet with it. */
  quotedMessageDeleted?: boolean | undefined;
  isAdminMessage?: boolean;
  /**
   * Written by an owner or admin of the forum topic, its Kernteam, which the comment shows.
   * Set in forum topics only; missing elsewhere and in caches from before.
   */
  byTopicAdmin?: boolean | undefined;
  /** The function that makes the sender Kernteam of the topic, the badge's text; see `byTopicAdmin`. */
  kernteamLabel?: string | undefined;
  /** When the sender last changed the text, shown as "Bearbeitet". Missing if never. */
  editedAt?: Date | undefined;
  /**
   * A forum moderator or flags hid or deleted it. A hidden one comes without its content to
   * everyone but its sender and the moderators. Missing elsewhere and in caches from before.
   */
  forumRemoval?: ForumRemovalInfo | undefined;
  /** the open flags of a forum comment, for its moderators only */
  forumFlags?: ForumOpenFlags | undefined;
  reactions?: {
    emoji: string;
    userId: string;
    userName: string;
  }[];
  isPendingOffline?: boolean;
  /**
   * Client-only: the server refused or lost this message. The bubble stays in place with a
   * retry action instead of disappearing. Absent in caches persisted by older versions.
   */
  sendFailed?: boolean;
}

interface ChatParticipant {
  id: string;
  name: string;
  isOnline: boolean;
  chatPermission: ChatMembershipPermission;
  description?: string | null;
  /** The profile picture from Cevi.DB; missing without one, and in caches from before. */
  pictureUrl?: string | undefined;
}

/**
 * One member of a chat as the details screen's list shows them, a page at a time through
 * `getChatMemberList`.
 */
export interface ChatMember {
  id: string;
  name: string;
  chatPermission: ChatMembershipPermission;
  description?: string | null;
  /** The profile picture from Cevi.DB; missing without one. */
  pictureUrl?: string | undefined;
  /** The language of their account; missing when not known, and in caches from before. */
  language?: Locale | undefined;
}

/** The other member of a one-to-one chat. */
export interface ChatPartner {
  id: string;
  name: string;
  isOnline: boolean;
  pictureUrl?: string | undefined;
  /** The language of their account; missing when not known, and in caches from before. */
  language?: Locale | undefined;
}

export interface ChatDetails {
  name: string;
  id: string;
  type: string;
  status: ChatStatus;
  caseNumber?: string | undefined;
  courseId?: string | null;
  /** whether `courseId` is a programme block or a Schichteinsatz; missing in older caches */
  courseType?: 'PROGRAM' | 'SHIFT' | undefined;
  archivedAt: Date | null;
  /** When the chat was created; missing in caches persisted before it was sent. */
  createdAt?: Date | undefined;
  messages: ChatMessage[];
  /**
   * The caller's own membership. An announcement or a forum topic, which shows its members
   * only themselves, sends nothing else of the chat's people; missing in caches persisted
   * before the summary replaced the member list, which hold `participants` instead.
   */
  self?: { chatPermission: ChatMembershipPermission } | undefined;
  /**
   * How many members the chat has, the caller included. Missing as `self` is, and in caches
   * persisted before the summary.
   */
  memberCount?: number | undefined;
  /**
   * Set when the caller sees only who leads the chat and themselves, see `Chat.membersHidden`;
   * `memberCount` still counts everybody.
   */
  membersHidden?: boolean | undefined;
  /**
   * The owners of the chat, whom its first system message names and leaving asks about.
   * Missing as `memberCount` is.
   */
  owners?: { id: string; name: string }[] | undefined;
  /**
   * Up to five members beside the caller, whom the header's member line names before it counts
   * the rest off `memberCount`. Missing as `memberCount` is.
   */
  heroes?: { id: string; name: string }[] | undefined;
  /**
   * The other member of a one-to-one chat, with their online state as the details were built.
   * Missing elsewhere, and in caches persisted before the summary.
   */
  partner?: ChatPartner | undefined;
  /**
   * Every member of the chat with their row, as older releases sent it for every chat but an
   * announcement or a forum topic. Superseded by the summary above and `getChatMemberList`;
   * only caches persisted before that release hold it, see #2796.
   */
  participants?: ChatParticipant[] | undefined;
  capabilities: string[];
  description?: string | null;
  /** The user hid the chat from their own list, see `hideChat`; missing in older caches. */
  isHidden?: boolean;
}
