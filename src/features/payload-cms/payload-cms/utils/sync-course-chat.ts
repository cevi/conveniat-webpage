import {
  getJoinedAsAdminMessagePayload,
  getJoinGroupMessagePayload,
  getLeftGroupMessagePayload,
} from '@/features/chat/api/utils/system-message-helpers';
import {
  courseChatModeOf,
  courseChatShowsMembers,
} from '@/features/payload-cms/payload-cms/utils/course-chat-mode';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { SYSTEM_SENDER_ID } from '@/lib/chat-shared';
import { chatPubSub, type ChatRealtimeEvent } from '@/lib/db/chat-pubsub';
import prisma from '@/lib/db/prisma';
import { publishMembershipRevoked } from '@/lib/db/publish-membership-revoked';
import {
  ChatCapability,
  ChatMembershipPermission,
  ChatType,
  CourseType,
  MessageEventType,
  MessageType,
} from '@/lib/prisma/enums';
import type { PrismaClientOrTransaction, StaticTranslationString } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { CollectionAfterChangeHook } from 'payload';

const logger = createLogger('schedule:course-chat');

const LEADS: ReadonlySet<ChatMembershipPermission> = new Set([
  ChatMembershipPermission.OWNER,
  ChatMembershipPermission.ADMIN,
]);

const chatCreatedText: StaticTranslationString = {
  de: 'Neuer Chat erstellt',
  en: 'New Chat created',
  fr: 'Nouveau chat créé',
};

const systemMessage = (
  payload: StaticTranslationString,
): {
  type: typeof MessageType.SYSTEM_MSG;
  contentVersions: { create: { payload: StaticTranslationString }[] };
  messageEvents: { create: { type: MessageEventType }[] };
} => ({
  type: MessageType.SYSTEM_MSG,
  contentVersions: { create: [{ payload }] },
  messageEvents: {
    create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
  },
});

const publish = (event: ChatRealtimeEvent, channel?: string): void => {
  (channel === undefined ? chatPubSub.publish(event) : chatPubSub.publish(channel, event)).catch(
    (error: unknown) => {
      logger.error('Failed to publish a change of a course chat', {
        error,
        'chat.id': event.chatId,
        'chat.event': event.type,
      });
    },
  );
};

/** What the chat of a block depends on. */
export type CourseChatEntry = Pick<
  CampScheduleEntry,
  | 'id'
  | 'title'
  | 'organiser'
  | 'group_chat'
  | 'group_chat_members_visible'
  | 'hide_participant_list'
>;

/**
 * Takes what names the others out of a chat whose members no longer see each other: who joined
 * and left, and the reactions of everybody but the organisers.
 */
const removeTracesOfMembers = async (
  tx: PrismaClientOrTransaction,
  chatId: string,
  leadIds: string[],
): Promise<void> => {
  const suffixes = [getJoinGroupMessagePayload('').de, getLeftGroupMessagePayload('').de];
  await tx.message.deleteMany({
    where: {
      chatId,
      type: MessageType.SYSTEM_MSG,
      OR: suffixes.map((suffix) => ({
        contentVersions: { some: { payload: { path: ['de'], string_ends_with: suffix } } },
      })),
    },
  });
  await tx.messageReaction.deleteMany({
    where: { message: { chatId }, userId: { notIn: leadIds } },
  });
};

/**
 * Brings the group chat of a programme block in line with the block: creates it once the block
 * has an organiser, makes the organisers its admins and everybody enrolled a member, and lets
 * them write and see each other as the editors chose. Does nothing when all of that is so.
 *
 * Run it in the transaction that changed the enrolments, or in one of its own. It takes the lock
 * of the course, so an enrolment and a save of the block never work on the same chat at once.
 *
 * @param afterCommit runs what tells the open apps, once the transaction is committed
 * @param isModeChanged the editors just switched the chat on, so an archived one opens again
 */
export const syncCourseChat = async (
  tx: PrismaClientOrTransaction,
  entry: CourseChatEntry,
  afterCommit: (callback: () => void) => void,
  isModeChanged = false,
): Promise<void> => {
  const mode = courseChatModeOf(entry);
  const isOn = mode !== 'none';
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${entry.id}))`;

  const existing = await tx.chat.findFirst({
    where: { courseId: entry.id, courseType: CourseType.PROGRAM },
    select: {
      uuid: true,
      status: true,
      capabilities: true,
      archivedAt: true,
      membersHidden: true,
      chatMemberships: { select: { userId: true, chatPermission: true } },
    },
  });
  if (existing === null && !isOn) return;

  const [organisers, enrolments] = await Promise.all([
    // an organiser who never opened the app may be in the CMS only
    tx.user.findMany({
      where: {
        uuid: {
          in: (entry.organiser ?? []).map((person) =>
            typeof person === 'string' ? person : person.id,
          ),
        },
      },
      select: { uuid: true, name: true },
    }),
    tx.enrollment.findMany({
      where: { courseId: entry.id, courseType: CourseType.PROGRAM },
      select: { user: { select: { uuid: true, name: true } } },
    }),
  ]);
  if (existing === null && organisers.length === 0) return;

  const leadIds = organisers.map((organiser) => organiser.uuid);
  const participantPermission =
    mode === 'everyone' ? ChatMembershipPermission.MEMBER : ChatMembershipPermission.GUEST;
  const wanted = new Map<string, { name: string; permission: ChatMembershipPermission }>([
    ...enrolments.map(
      ({ user }) => [user.uuid, { name: user.name, permission: participantPermission }] as const,
    ),
    ...organisers.map(
      ({ uuid, name }) => [uuid, { name, permission: ChatMembershipPermission.ADMIN }] as const,
    ),
  ]);
  // a chat that is switched off keeps what its members saw of each other
  const membersHidden = isOn ? !courseChatShowsMembers(entry) : existing?.membersHidden === true;

  if (existing === null) {
    const { uuid: chatId } = await tx.chat.create({
      data: {
        name: entry.title,
        type: ChatType.COURSE_GROUP,
        courseId: entry.id,
        courseType: CourseType.PROGRAM,
        membersHidden,
        messages: { create: systemMessage(chatCreatedText) },
        chatMemberships: {
          create: [...wanted].map(([userId, { permission }]) => ({
            userId,
            chatPermission: permission,
          })),
        },
        capabilities: [
          ChatCapability.CAN_SEND_MESSAGES,
          ChatCapability.THREADS,
          // a reaction names whoever gave it
          ...(membersHidden ? [] : [ChatCapability.EMOJI_REACTIONS]),
        ],
      },
      select: { uuid: true },
    });
    afterCommit(() => {
      logger.info('Course chat created', { 'chat.id': chatId, 'course.id': entry.id });
      for (const userId of wanted.keys()) {
        publish({ type: 'new_chat', chatId, senderId: SYSTEM_SENDER_ID }, userId);
      }
    });
    return;
  }

  const { uuid: chatId, chatMemberships } = existing;
  const memberIds = new Set(chatMemberships.map(({ userId }) => userId));
  // nobody joins a chat that is switched off
  const joining = isOn ? [...wanted].filter(([userId]) => !memberIds.has(userId)) : [];
  const leaving = chatMemberships
    .filter(({ userId }) => !wanted.has(userId))
    .map(({ userId }) => userId);
  const changed = chatMemberships.filter(({ userId, chatPermission }) => {
    const permission = wanted.get(userId)?.permission;
    if (permission === undefined || permission === chatPermission) return false;
    return !(permission === ChatMembershipPermission.ADMIN && LEADS.has(chatPermission));
  });

  if (joining.length > 0) {
    await tx.chatMembership.createMany({
      data: joining.map(([userId, { permission }]) => ({
        userId,
        chatId,
        chatPermission: permission,
      })),
      skipDuplicates: true,
    });
  }
  if (leaving.length > 0) {
    await tx.chatMembership.deleteMany({ where: { chatId, userId: { in: leaving } } });
  }
  for (const permission of [ChatMembershipPermission.ADMIN, participantPermission]) {
    const userIds = changed
      .filter(({ userId }) => wanted.get(userId)?.permission === permission)
      .map(({ userId }) => userId);
    if (userIds.length === 0) continue;
    await tx.chatMembership.updateMany({
      where: { chatId, userId: { in: userIds } },
      data: { chatPermission: permission },
    });
  }

  const messages: StaticTranslationString[] = [];
  for (const [, { name, permission }] of joining) {
    if (permission === ChatMembershipPermission.ADMIN) {
      messages.push(getJoinedAsAdminMessagePayload(name));
    } else if (!membersHidden) {
      messages.push(getJoinGroupMessagePayload(name));
    }
  }
  if (leaving.length > 0 && !membersHidden) {
    const gone = await tx.user.findMany({
      where: { uuid: { in: leaving } },
      select: { name: true },
    });
    for (const { name } of gone) messages.push(getLeftGroupMessagePayload(name));
  }
  for (const payload of messages) {
    await tx.message.create({ data: { chatId, ...systemMessage(payload) } });
  }

  const isVisibilityChanged = membersHidden !== existing.membersHidden;
  if (isVisibilityChanged && membersHidden) await removeTracesOfMembers(tx, chatId, leadIds);

  let { archivedAt } = existing;
  if (!isOn) archivedAt ??= new Date();
  else if (isModeChanged) archivedAt = null;
  const isArchivedChanged = archivedAt !== existing.archivedAt;

  if (
    joining.length + leaving.length + changed.length === 0 &&
    !isVisibilityChanged &&
    !isArchivedChanged
  ) {
    return;
  }

  const capabilities = isVisibilityChanged
    ? [
        ...existing.capabilities.filter(
          (capability) => capability !== ChatCapability.EMOJI_REACTIONS,
        ),
        ...(membersHidden ? [] : [ChatCapability.EMOJI_REACTIONS]),
      ]
    : existing.capabilities;
  await tx.chat.update({
    where: { uuid: chatId },
    data: {
      membersHidden,
      archivedAt,
      capabilities,
      contentChangeSeq: { increment: 1 },
      ...(messages.length > 0 ? { lastUpdate: new Date() } : {}),
    },
  });

  afterCommit(() => {
    for (const [userId] of joining) {
      publish({ type: 'new_chat', chatId, senderId: SYSTEM_SENDER_ID }, userId);
    }
    for (const userId of leaving) void publishMembershipRevoked(userId, chatId, SYSTEM_SENDER_ID);
    if (isVisibilityChanged || isArchivedChanged) {
      publish({
        type: 'chat_updated',
        chatId,
        senderId: SYSTEM_SENDER_ID,
        chat: {
          status: existing.status,
          capabilities,
          archivedAt: archivedAt?.toISOString() ?? null,
        },
      });
    }
  });
};

/** Runs `syncCourseChat` in a transaction of its own, for what changes a block outside tRPC. */
export const syncCourseChatInTransaction = async (
  entry: CourseChatEntry,
  isModeChanged = false,
): Promise<void> => {
  const callbacks: (() => void)[] = [];
  await prisma.$transaction((tx) =>
    syncCourseChat(tx, entry, (callback) => callbacks.push(callback), isModeChanged),
  );
  for (const callback of callbacks) callback();
};

/** Keeps the group chat of a programme block in step with every save of the block. */
export const syncCourseChatOnChange: CollectionAfterChangeHook<CampScheduleEntry> = async ({
  doc,
  previousDoc,
  req,
}) => {
  // the whole camp reads the name of the chat, so it is the German title, whatever is edited
  const german =
    req.locale === 'de'
      ? doc
      : await req.payload.findByID({
          collection: 'camp-schedule-entry',
          id: doc.id,
          depth: 0,
          locale: 'de',
          select: { title: true },
          req,
        });
  const previous = previousDoc as Partial<CampScheduleEntry> | undefined;
  await syncCourseChatInTransaction(
    { ...doc, title: german.title },
    courseChatModeOf(doc) !== courseChatModeOf({ ...previous }),
  );
};
