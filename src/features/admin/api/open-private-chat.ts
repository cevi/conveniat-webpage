// eslint-disable-next-line import/no-restricted-paths
import { getMessagePreviewText } from '@/features/chat/api/utils/get-message-preview-text';
import { getRolesOfGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  CHAT_ENTITY,
  PRIVATE_CHAT_REASONS,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { withAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { PRIVATE_CHAT_TYPES } from '@/lib/chat-admin-access';
import { isImageKeyOfChat } from '@/lib/chat-images';
import { createPresignedDownloadUrl } from '@/lib/presigned-urls';
import { trpcFullAdminProcedure } from '@/trpc/init';
import type { StaticTranslationString } from '@/types/types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

export interface PrivateChatMessage {
  id: string;
  createdAt: Date;
  /** none for a message of the system */
  sender: { id: string; name: string } | undefined;
  text: string | StaticTranslationString;
  /** signed for an hour */
  imageUrls: string[];
}

/** The keys of the images a message carries: a photo of its own, or those of a forum post. */
const imageKeysOf = (payload: unknown, chatId: string): string[] => {
  if (typeof payload !== 'object' || payload === null) return [];
  const { url, images } = payload as Record<string, unknown>;
  return [url, ...(Array.isArray(images) ? (images as unknown[]) : [])].filter(
    (key): key is string => typeof key === 'string' && isImageKeyOfChat(key, chatId),
  );
};

/**
 * The messages of a private chat, for a full admin who is not a member of it. They are handed out
 * only once the audit log holds who opened the chat and why, and once per entry: reading what was
 * written since means opening the chat again.
 */
export const openPrivateChat = trpcFullAdminProcedure
  .input(
    z.object({
      chatId: z.uuid(),
      reason: z.enum(PRIVATE_CHAT_REASONS),
      note: z.string().trim().min(1).max(500),
    }),
  )
  .mutation(async ({ ctx, input: { chatId, reason, note } }) => {
    const { prisma, user } = ctx;
    const chat = await prisma.chat.findUnique({
      where: { uuid: chatId },
      select: {
        type: true,
        name: true,
        chatMemberships: { select: { user: { select: { name: true } } } },
      },
    });
    if (!chat) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chat not found' });
    if (!PRIVATE_CHAT_TYPES.includes(chat.type)) throw new TRPCError({ code: 'FORBIDDEN' });

    const messages = await withAuditEvent(
      {
        actorId: user.uuid,
        actorName: user.name,
        actorRoles: getRolesOfGroups(user.group_ids),
        channel: 'admin',
        area: 'chat',
        action: 'private-chat-opened',
        entity: CHAT_ENTITY,
        targetId: chatId,
        targetName:
          chat.name === '' ? chat.chatMemberships.map((m) => m.user.name).join(', ') : chat.name,
        details: { reason, note },
      },
      () =>
        prisma.message.findMany({
          where: { chatId },
          select: {
            uuid: true,
            createdAt: true,
            deletedAt: true,
            contentVersions: { orderBy: { revision: 'desc' }, take: 1, select: { payload: true } },
            sender: { select: { uuid: true, name: true } },
          },
          orderBy: { seq: 'asc' },
        }),
    );

    return {
      recordedAt: new Date(),
      messages: await Promise.all(
        messages.map(async (message): Promise<PrivateChatMessage> => ({
          id: message.uuid,
          createdAt: message.createdAt,
          sender: message.sender
            ? { id: message.sender.uuid, name: message.sender.name }
            : undefined,
          text: getMessagePreviewText(message),
          // what a deleted message showed stays hidden here as well
          imageUrls:
            message.deletedAt === null
              ? await Promise.all(
                  imageKeysOf(message.contentVersions[0]?.payload, chatId).map((key) =>
                    createPresignedDownloadUrl(key),
                  ),
                )
              : [],
        })),
      ),
    };
  });
