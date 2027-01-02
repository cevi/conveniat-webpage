import type { ChatMember } from '@/features/chat/api/types';
import {
  areMembersHiddenFrom,
  visibleMembersWhere,
} from '@/features/chat/api/utils/visible-members';
import { CHAT_MEMBER_PAGE_SIZE } from '@/features/chat/constants';
import { trpcBaseProcedure } from '@/trpc/init';
import { accountLanguageOf } from '@/utils/account-language';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

/**
 * The members of one chat, a page at a time, for the details screen's list: a Quartier chat
 * has some 500 of them, and no screen needs them all at once — the chat's details summarise
 * the rest, see #2796.
 *
 * The pages walk the members by their user id, so a page never repeats or skips one while the
 * list grows. A chat whose members do not see each other answers with its admins and the user
 * themselves, unless they are one of its admins. A chat the user is not a member of answers exactly like one that does not exist,
 * as in `getChat`.
 */
export const getChatMemberList = trpcBaseProcedure
  .input(
    z.object({
      chatId: z.uuid(),
      // the user id the previous page ended with
      cursor: z.string().nullish(),
      limit: z.number().min(1).max(100).default(CHAT_MEMBER_PAGE_SIZE),
    }),
  )
  .query(
    async ({ input, ctx }): Promise<{ items: ChatMember[]; nextCursor: string | undefined }> => {
      const { chatId, cursor, limit } = input;
      const { user, prisma } = ctx;

      const membership = await prisma.chatMembership.findFirst({
        where: { chatId, userId: user.uuid },
        select: { chatPermission: true, chat: { select: { membersHidden: true } } },
      });
      if (membership === null) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Chat with ID ${chatId} not found or access denied`,
        });
      }

      const members = await prisma.chatMembership.findMany({
        where: {
          chatId,
          ...(cursor == null ? {} : { userId: { gt: cursor } }),
          ...(areMembersHiddenFrom(membership.chat, membership.chatPermission)
            ? visibleMembersWhere(user.uuid)
            : {}),
        },
        orderBy: { userId: 'asc' },
        take: limit + 1, // one extra row tells whether there is a next page
        select: {
          chatPermission: true,
          user: {
            select: {
              uuid: true,
              name: true,
              description: true,
              profilePictureVersion: true,
              locale: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (members.length > limit) {
        members.pop();
        nextCursor = members.at(-1)?.user.uuid;
      }

      return {
        items: members.map((member) => ({
          id: member.user.uuid,
          name: member.user.name,
          chatPermission: member.chatPermission,
          description: member.user.description,
          pictureUrl: profilePictureUrlOrUndefined(
            member.user.uuid,
            member.user.profilePictureVersion,
          ),
          language: accountLanguageOf(member.user.locale),
        })),
        nextCursor,
      };
    },
  );
