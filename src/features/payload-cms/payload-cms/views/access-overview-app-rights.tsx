import type { ForumRight } from '@/features/payload-cms/payload-cms/components/access-overview/access-forum-rights';
import { AccessForumRights } from '@/features/payload-cms/payload-cms/components/access-overview/access-forum-rights';
import {
  getFunktionDirectory,
  toFunktionIds,
} from '@/features/payload-cms/payload-cms/utils/funktionen';
import { forumRightsTexts as texts } from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import prisma from '@/lib/db/prisma';
import type { Locale } from '@/types/types';
import Link from 'next/link';
import type { PayloadRequest } from 'payload';
import type React from 'react';

const formatShiftEnd = (end: string, locale: Locale): string =>
  new Date(end).toLocaleString(`${locale}-CH`, {
    timeZone: 'Europe/Zurich',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

/** The topics the person is Kernteam of, each with the functions of theirs that make them so. */
const loadTopicRights = async (
  personId: string,
  adminRoute: string,
  locale: Locale,
  request: PayloadRequest,
): Promise<ForumRight[]> => {
  const memberships = await prisma.chatMembership.findMany({
    where: {
      userId: personId,
      chatPermission: { in: ['OWNER', 'ADMIN'] },
      chat: { type: 'FORUM' },
    },
    select: {
      chatId: true,
      chatPermission: true,
      chat: { select: { name: true } },
      user: { select: { funktionIds: true } },
    },
    orderBy: { chat: { name: 'asc' } },
  });
  if (memberships.length === 0) return [];
  const [topics, directory] = await Promise.all([
    request.payload.find({
      collection: 'forum-topics',
      where: { chatUuid: { in: memberships.map(({ chatId }) => chatId) } },
      depth: 0,
      pagination: false,
      select: { chatUuid: true, kernteamFunktionen: true },
      req: request,
    }),
    getFunktionDirectory(request.payload, locale),
  ]);

  return memberships.map(({ chatId, chatPermission, chat, user }) => {
    const topic = topics.docs.find((document_) => document_.chatUuid === chatId);
    const href =
      topic === undefined ? undefined : `${adminRoute}/collections/forum-topics/${topic.id}`;
    const funktionen = toFunktionIds(topic?.kernteamFunktionen).filter((id) =>
      user.funktionIds.includes(id),
    );
    const isCreator = chatPermission === 'OWNER';
    return {
      id: chatId,
      scope: 'topic',
      target: { label: chat.name, href },
      reason: (
        <span key={chatId}>
          {texts.kernteam[locale]}
          {isCreator && `, ${texts.topicCreator[locale]}`}
          {funktionen.map((id) => (
            <span key={id}>
              {', '}
              <Link href={`${adminRoute}/collections/funktionen/${id}`}>
                {directory.get(id)?.label ?? id}
              </Link>
            </span>
          ))}
        </span>
      ),
      // whoever created the topic stays its owner, whatever functions are picked on it
      change:
        isCreator || href === undefined ? undefined : { label: texts.changeKernteam[locale], href },
    };
  });
};

/** The piket shift for forum chats that runs now; with overlapping ones, the last to end. */
const loadPiketRights = async (
  personId: string,
  adminRoute: string,
  locale: Locale,
  request: PayloadRequest,
): Promise<ForumRight[]> => {
  const now = new Date().toISOString();
  const { docs } = await request.payload.find({
    collection: 'piket-schedules',
    where: {
      and: [
        { startTime: { less_than_equal: now } },
        { endTime: { greater_than_equal: now } },
        { chatTypes: { contains: 'FORUM' } },
        { users: { contains: personId } },
      ],
    },
    depth: 0,
    sort: '-endTime',
    limit: 1,
    req: request,
  });
  return docs.map((shift) => ({
    id: shift.id,
    scope: 'all',
    target: { label: texts.allTopics[locale] },
    reason: `${texts.piketUntil[locale]} ${formatShiftEnd(shift.endTime, locale)}`,
    change: {
      label: texts.changePiket[locale],
      href: `${adminRoute}/collections/piket-schedules/${shift.id}`,
    },
  }));
};

/** The posts forwarded to the person. A post they took themselves grants nothing. */
const loadAssignmentRights = async (personId: string, locale: Locale): Promise<ForumRight[]> => {
  const assignments = await prisma.forumPostAssignment.findMany({
    where: { assigneeId: personId, endedAt: null, kind: 'HELPER' },
    select: {
      id: true,
      messageId: true,
      post: { select: { title: true } },
      assignedBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return assignments.map(({ id, messageId, post, assignedBy }) => {
    const href = `/app/forum/${messageId}`;
    return {
      id,
      scope: 'post',
      target: { label: post.title, href, isInApp: true },
      reason: `${texts.assignmentFrom[locale]} ${assignedBy.name}`,
      change: { label: texts.openPost[locale], href, isInApp: true },
    };
  });
};

/**
 * The forum's rights of one person: through a role that runs the forum, as Kernteam of a topic, on
 * piket duty now, and on the posts forwarded to them. Read from the same places
 * `resolveForumModerator` reads, so the page shows what the app decides.
 */
export const AccessOverviewAppRights: React.FC<{
  personId: string;
  /** The groups through which the person runs the forum; undefined when they do not. */
  zentraleReason: React.ReactNode;
  adminRoute: string;
  locale: Locale;
  req: PayloadRequest;
}> = async ({ personId, zentraleReason, adminRoute, locale, req }) => {
  const [topics, piket, assignments] = await Promise.all([
    loadTopicRights(personId, adminRoute, locale, req),
    loadPiketRights(personId, adminRoute, locale, req),
    loadAssignmentRights(personId, locale),
  ]);
  const zentrale: ForumRight[] =
    zentraleReason === undefined
      ? []
      : [
          {
            id: 'zentrale',
            scope: 'all',
            target: { label: texts.allTopics[locale] },
            reason: zentraleReason,
          },
        ];

  return (
    <AccessForumRights
      rights={[...zentrale, ...piket, ...topics, ...assignments]}
      givenAt={[
        { label: texts.topicList[locale], href: `${adminRoute}/collections/forum-topics` },
        { label: texts.piketList[locale], href: `${adminRoute}/collections/piket-schedules` },
      ]}
      locale={locale}
    />
  );
};
