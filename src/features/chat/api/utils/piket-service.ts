import { isHelpChatType } from '@/lib/chat-action-permissions';
import { SYSTEM_SENDER_ID } from '@/lib/chat-shared';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import prisma from '@/lib/db/prisma';
import { unhideMembershipForUser } from '@/lib/db/unhide-chat-memberships';
import {
  ChatMembershipPermission,
  ChatType,
  MessageEventType,
  MessageType,
} from '@/lib/prisma/enums';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import type { Payload } from 'payload';
import { getPayload } from 'payload';

const logger = createLogger('chat:piket');

export interface PiketMember {
  id: string;
  name: string;
}

interface PiketScheduleDocument {
  id: string;
  startTime: string;
  endTime: string;
  chatTypes: string[];
  users?:
    | Array<string | { id: string; fullName?: string; nickname?: string }>
    | string
    | { id: string; fullName?: string; nickname?: string }
    | null;
}

/** The shift that puts someone on duty, as the forum protocol records it. */
export interface PiketShift {
  scheduleId: string;
  start: Date;
  end: Date;
}

/**
 * The shift during which `userId` is on duty for chats of `chatType` at `date`, or undefined
 * when they are not. With overlapping entries, the one that ends last.
 */
export async function findActivePiketShift(
  userId: string,
  chatType: ChatType,
  date: Date = new Date(),
): Promise<PiketShift | undefined> {
  const payload = await getPayload({ config });
  const dateString = date.toISOString();
  const entriesResult = (await payload.find({
    collection: 'piket-schedules' as never,
    where: {
      and: [
        { startTime: { less_than_equal: dateString } },
        { endTime: { greater_than_equal: dateString } },
        { chatTypes: { contains: chatType } },
        { users: { contains: userId } },
      ],
    },
    depth: 0,
    sort: '-endTime',
    limit: 1,
  })) as unknown as { docs: PiketScheduleDocument[] };

  const entry = entriesResult.docs[0];
  if (entry === undefined) return undefined;
  return { scheduleId: entry.id, start: new Date(entry.startTime), end: new Date(entry.endTime) };
}

export async function getActivePiketMembers(
  chatType: ChatType,
  date: Date = new Date(),
): Promise<PiketMember[]> {
  const payload = await getPayload({ config });
  const dateString = date.toISOString();

  // Cast collection to 'never' to bypass CMS auto-types constraint cleanly without using 'any'
  const entriesResult = (await payload.find({
    collection: 'piket-schedules' as never,
    where: {
      and: [
        { startTime: { less_than_equal: dateString } },
        { endTime: { greater_than_equal: dateString } },
        { chatTypes: { contains: chatType } },
      ],
    },
    depth: 1,
    pagination: false,
  })) as unknown as { docs: PiketScheduleDocument[] };

  const entries = entriesResult.docs;
  const uniqueUsers = new Map<string, PiketMember>();

  for (const entry of entries) {
    const users = entry.users;
    if (users === null || users === undefined) {
      continue;
    }

    const usersList = Array.isArray(users) ? users : [users];

    for (const u of usersList) {
      if (typeof u === 'object') {
        const formatted = formatUserFullName(u.fullName, u.nickname);
        uniqueUsers.set(u.id, {
          id: u.id,
          name: formatted === '' ? 'Piket Member' : formatted,
        });
      } else {
        uniqueUsers.set(u, {
          id: u,
          name: 'Piket Member',
        });
      }
    }
  }

  return [...uniqueUsers.values()];
}

/**
 * Syncs currently active piket members to all matching open chats that are not archived.
 * Note: Piket members are intentionally kept in the chat once added, even after their shift ends,
 * to ensure continuity of context and conversation history for the emergency/support ticket they responded to.
 */
export async function syncPiketMembersToOpenChats(payload: Payload): Promise<void> {
  const now = new Date();
  const dateString = now.toISOString();

  // Find all currently active schedules
  const activeSchedules = (await payload.find({
    collection: 'piket-schedules' as never,
    where: {
      and: [
        { startTime: { less_than_equal: dateString } },
        { endTime: { greater_than_equal: dateString } },
      ],
    },
    depth: 1,
    pagination: false,
  })) as unknown as { docs: PiketScheduleDocument[] };

  for (const schedule of activeSchedules.docs) {
    const users = schedule.users;
    if (users === null || users === undefined) {
      continue;
    }
    const chatTypes = schedule.chatTypes;
    if (chatTypes.length === 0) {
      continue;
    }

    const usersList = Array.isArray(users) ? users : [users];

    // Normalize user list
    const membersToSync: PiketMember[] = [];
    for (const u of usersList) {
      if (typeof u === 'object') {
        const formatted = formatUserFullName(u.fullName, u.nickname);
        membersToSync.push({
          id: u.id,
          name: formatted === '' ? 'Piket Member' : formatted,
        });
      } else if (typeof u === 'string') {
        membersToSync.push({
          id: u,
          name: 'Piket Member',
        });
      }
    }

    if (membersToSync.length === 0) {
      continue;
    }

    // Find all open, unarchived chats matching the schedule target types; forum duty covers
    // the private conversations of the topics as well
    const types = chatTypes as ChatType[];
    const openChats = await prisma.chat.findMany({
      where: {
        status: 'OPEN',
        archivedAt: null,
        type: {
          in: types.includes(ChatType.FORUM) ? [...types, ChatType.FORUM_CONVERSATION] : types,
        },
      },
      include: {
        chatMemberships: true,
      },
    });

    for (const chat of openChats) {
      for (const member of membersToSync) {
        // Check if user is already a member
        const membership = chat.chatMemberships.find((m) => m.userId === member.id);
        if (membership !== undefined) {
          // Whoever is on duty sees every open case, also one they hid while it was closed. Not
          // a forum conversation: that may be hidden while open, and this runs again and again.
          if (membership.hasDeleted && isHelpChatType(chat.type)) {
            await unhideMembershipForUser({
              prisma,
              chatId: chat.uuid,
              userId: member.id,
              actorId: SYSTEM_SENDER_ID,
            });
          }
          continue;
        }

        // Upsert user in Postgres to satisfy foreign key constraints
        await prisma.user.upsert({
          where: { uuid: member.id },
          create: {
            uuid: member.id,
            name: member.name,
            lastSeen: new Date('1970-01-01T00:00:00Z'),
          },
          update: {
            name: member.name,
          },
        });

        // Add user to chat membership safely using upsert to avoid race conditions
        await prisma.chatMembership.upsert({
          where: {
            userId_chatId: {
              userId: member.id,
              chatId: chat.uuid,
            },
          },
          create: {
            chatId: chat.uuid,
            userId: member.id,
            chatPermission: ChatMembershipPermission.MEMBER,
          },
          update: {},
        });

        // A forum topic or conversation shows its top-level messages as posts, so a system message would read
        // as one, and it never appears in the chat list a new_chat event refreshes.
        if (chat.type === ChatType.FORUM || chat.type === ChatType.FORUM_CONVERSATION) continue;

        // Localized system message text (since background cron runs without locale context, default to German/English)
        const messageText = `${member.name} wurde automatisch hinzugefügt (Piket-Dienst)`;

        // Create system message
        const systemMessage = await prisma.message.create({
          data: {
            chatId: chat.uuid,
            type: MessageType.SYSTEM_MSG,
            contentVersions: {
              create: [
                {
                  payload: messageText,
                },
              ],
            },
            messageEvents: {
              create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
            },
          },
        });

        // Update chat last update
        await prisma.chat.update({
          where: { uuid: chat.uuid },
          data: { lastUpdate: new Date() },
        });

        // Publish new_message event via pub/sub so the UI refreshes instantly
        chatPubSub
          .publish({
            type: 'new_message',
            chatId: chat.uuid,
            senderId: SYSTEM_SENDER_ID,
            message: {
              id: systemMessage.uuid,
              createdAt: systemMessage.createdAt,
              messagePayload: messageText,
              senderId: SYSTEM_SENDER_ID,
              status: MessageEventType.STORED,
              type: MessageType.SYSTEM_MSG,
            },
          })
          .catch((error: unknown) => {
            logger.error('Failed to publish the member-added event during the background sync', {
              error,
              'chat.id': chat.uuid,
              'message.id': systemMessage.uuid,
            });
          });

        // Notify the added piket member on their personal channel: their SSE
        // connection is not subscribed to this chat yet, so their open chat
        // overview would otherwise only show the chat after a reload.
        chatPubSub
          .publish(member.id, {
            type: 'new_chat',
            chatId: chat.uuid,
            senderId: SYSTEM_SENDER_ID,
          })
          .catch((error: unknown) => {
            logger.error('Failed to publish the new_chat event to a synced piket member', {
              error,
              'chat.id': chat.uuid,
              'user.id': member.id,
            });
          });
      }
    }
  }
}
