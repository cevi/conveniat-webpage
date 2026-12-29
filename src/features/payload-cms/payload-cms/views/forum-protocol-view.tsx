import { canManageForum } from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  PROTOCOL_PAGE_SIZE,
  ProtocolPage,
} from '@/features/payload-cms/payload-cms/components/protocol/protocol-page';
import type { ProtocolEntry } from '@/features/payload-cms/payload-cms/components/protocol/protocol-table';
import {
  formatProtocolTime,
  protocolTexts,
} from '@/features/payload-cms/payload-cms/components/protocol/protocol-texts';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import prisma from '@/lib/db/prisma';
import {
  FORUM_FLAG_REASONS,
  FORUM_POST_KINDS,
  FORUM_POST_STATUSES,
  forumCapacityLabel,
  forumFlagReasonLabel,
  forumKindLabel,
  forumStatusLabel,
} from '@/lib/forum-shared';
import type { ForumAuditEvent, Prisma } from '@/lib/prisma/client';
import type { ForumActorCapacity, ForumAuditAction } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import { campInstantOf } from '@/utils/camp-clock';
import { redirect } from 'next/navigation';
import type { AdminViewServerProps } from 'payload';
import type React from 'react';

const MINUTES_PER_DAY = 1440;

const title: StaticTranslationString = {
  de: 'Forum-Protokoll',
  en: 'Forum protocol',
  fr: 'Protocole du forum',
};

const intro: StaticTranslationString = {
  de: 'Jede Änderung an Beiträgen und Kommentaren, die nicht von der Person selbst stammt: durch das Kernteam eines Themas, das Piket im Dienst, die Zentrale, beauftragte Personen und die Meldungen von Teilnehmenden. Ausgeblendete und gelöschte Texte bleiben hier lesbar. Das Protokoll lässt sich nicht bearbeiten oder löschen; eine rückgängig gemachte Änderung ist ein neuer Eintrag.',
  en: 'Every change to posts and comments not made by their author: by the core team of a topic, the piket on duty, the Zentrale, assigned helpers and the flags of participants. Hidden and deleted texts stay readable here. The protocol cannot be edited or deleted; an undone change is a new entry.',
  fr: 'Chaque modification de publications et de commentaires qui ne vient pas de leur auteur : par l’équipe centrale d’un thème, le piquet de service, la Zentrale, les personnes mandatées et les signalements des participants. Les textes masqués et supprimés restent lisibles ici. Le protocole ne peut être ni modifié ni supprimé ; une modification annulée est une nouvelle entrée.',
};

const actionLabel: Record<ForumAuditAction, StaticTranslationString> = {
  STATUS_CHANGED: { de: 'Status', en: 'Status', fr: 'Statut' },
  PINNED: { de: 'Angeheftet', en: 'Pinned', fr: 'Épinglé' },
  UNPINNED: { de: 'Nicht mehr angeheftet', en: 'Unpinned', fr: 'Désépinglé' },
  ANSWER_MARKED: { de: 'Antwort markiert', en: 'Answer marked', fr: 'Réponse marquée' },
  ANSWER_UNMARKED: { de: 'Antwort entfernt', en: 'Answer unmarked', fr: 'Réponse retirée' },
  MERGED: { de: 'Zusammengeführt', en: 'Merged', fr: 'Fusionné' },
  UNMERGED: { de: 'Zusammenführung aufgehoben', en: 'Unmerged', fr: 'Fusion annulée' },
  DELETED: { de: 'Gelöscht', en: 'Deleted', fr: 'Supprimé' },
  ASSIGNED: { de: 'Beauftragt', en: 'Assigned', fr: 'Mandaté' },
  APPROVED: { de: 'Freigegeben', en: 'Approved', fr: 'Approuvé' },
  ASSIGNMENT_ENDED: {
    de: 'Auftrag zurückgezogen',
    en: 'Assignment withdrawn',
    fr: 'Mission retirée',
  },
  MOVED: { de: 'Verschoben', en: 'Moved', fr: 'Déplacé' },
  HIDDEN: { de: 'Ausgeblendet', en: 'Hidden', fr: 'Masqué' },
  RESTORED: { de: 'Wieder eingeblendet', en: 'Shown again', fr: 'Réaffiché' },
  FLAGS_DISMISSED: { de: 'Meldungen verworfen', en: 'Flags dismissed', fr: 'Signalements rejetés' },
  KIND_CHANGED: { de: 'Art geändert', en: 'Kind changed', fr: 'Type modifié' },
};

const labels = {
  topic: { de: 'Thema', en: 'Topic', fr: 'Thème' },
  shift: { de: 'Schicht', en: 'Shift', fr: 'Service' },
  sentBy: { de: 'beauftragt von', en: 'assigned by', fr: 'mandaté par' },
  note: { de: 'Notiz', en: 'Note', fr: 'Note' },
  deletedText: { de: 'Entfernter Text', en: 'Removed text', fr: 'Texte retiré' },
} satisfies Record<string, StaticTranslationString>;

const CAPACITIES: ForumActorCapacity[] = [
  'TOPIC_ADMIN',
  'PIKET',
  'ZENTRALE',
  'DELEGATE',
  'AUTOMATIC',
];

const shiftTime = (date: Date, locale: Locale): string =>
  date.toLocaleString(locale === 'de' ? 'de-CH' : locale, {
    timeZone: 'Europe/Zurich',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

const recordOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

const statusName = (value: unknown, locale: Locale): string => {
  const status = FORUM_POST_STATUSES.find((candidate) => candidate === value);
  return status === undefined ? textOf(value) : forumStatusLabel[status][locale];
};

/** What changed, in a line: the status from and to, the post it was merged into, and so on. */
const describeChange = (
  event: { action: ForumAuditAction; before: unknown; after: unknown },
  locale: Locale,
): string => {
  const before = recordOf(event.before);
  const after = recordOf(event.after);
  switch (event.action) {
    case 'STATUS_CHANGED': {
      return `${statusName(before['status'], locale)} → ${statusName(after['status'], locale)}`;
    }
    case 'MERGED': {
      return `→ «${textOf(after['intoTitle'])}»`;
    }
    case 'ASSIGNED': {
      return `→ ${textOf(after['assigneeName'])}`;
    }
    case 'ASSIGNMENT_ENDED': {
      return textOf(before['assigneeName']);
    }
    case 'MOVED': {
      return `«${textOf(before['topicName'])}» → «${textOf(after['topicName'])}»`;
    }
    case 'KIND_CHANGED': {
      const from = FORUM_POST_KINDS.find((kind) => kind === before['kind']);
      const to = FORUM_POST_KINDS.find((kind) => kind === after['kind']);
      return from === undefined || to === undefined
        ? ''
        : `${forumKindLabel[from][locale]} → ${forumKindLabel[to][locale]}`;
    }
    case 'HIDDEN':
    case 'DELETED': {
      const reason = FORUM_FLAG_REASONS.find((value) => value === after['reason']);
      return reason === undefined ? '' : forumFlagReasonLabel[reason][locale];
    }
    default: {
      return '';
    }
  }
};

/** An entry of the protocol as a row of the table all protocols share. */
const toProtocolEntry = (event: ForumAuditEvent, locale: Locale): ProtocolEntry => {
  const removedText =
    event.action === 'DELETED' || event.action === 'HIDDEN'
      ? textOf(recordOf(event.before)['text'])
      : '';
  return {
    id: event.id,
    time: formatProtocolTime(event.createdAt, locale),
    person: event.actorName,
    personDetails: [
      forumCapacityLabel[event.capacity][locale],
      ...(event.shiftStart === null || event.shiftEnd === null
        ? []
        : [
            `${labels.shift[locale]} ${shiftTime(event.shiftStart, locale)} – ${shiftTime(event.shiftEnd, locale)}`,
          ]),
      ...(event.delegatedByName === null
        ? []
        : [`${labels.sentBy[locale]} ${event.delegatedByName}`]),
    ],
    action: actionLabel[event.action][locale],
    summary: describeChange(event, locale),
    details: [
      ...(event.note === null ? [] : [`${labels.note[locale]}: «${event.note}»`]),
      ...(removedText === '' ? [] : [`${labels.deletedText[locale]}: «${removedText}»`]),
    ],
    entity: event.topicName,
    target: event.postTitle,
    href: `/app/forum/${event.messageId}`,
    opensNewTab: true,
  };
};

/** The midnight a day (`YYYY-MM-DD`) starts or ends with on the camp's clock. */
const midnightOf = (day: string | undefined, edge: 'start' | 'end'): Date | undefined => {
  if (day === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  if (Number.isNaN(Date.parse(day))) return undefined;
  return campInstantOf(day, edge === 'start' ? 0 : MINUTES_PER_DAY);
};

/**
 * Admin view at `/admin/forum-protocol`: the forum's protocol, newest first, filtered by topic,
 * person, capacity, action and time. Read only; the table refuses every write but an insert.
 * For the same people who manage the forum topics, `canManageForum`.
 */
export default async function ForumProtocolView(
  viewProperties: AdminViewServerProps,
): Promise<React.ReactElement> {
  const { initPageResult, searchParams } = viewProperties;
  const { req } = initPageResult;
  const { payload, i18n, user } = req;
  const adminRoute = payload.config.routes.admin;
  if (!user || !canManageForum({ req })) redirect(adminRoute);
  const locale: Locale = getAdminLocale(i18n);

  const parameter = (name: string): string | undefined => {
    const value = searchParams?.[name];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const before = parameter('before');
  const topic = parameter('topic');
  const capacity = CAPACITIES.find((value) => value === parameter('capacity'));
  const actions = Object.keys(actionLabel) as ForumAuditAction[];
  const action = actions.find((value) => value === parameter('action'));
  const person = parameter('person');
  const from = midnightOf(parameter('from'), 'start');
  const until = midnightOf(parameter('until'), 'end');

  const filters = {
    ...(capacity === undefined ? {} : { capacity }),
    ...(person === undefined ? {} : { person }),
    ...(action === undefined ? {} : { action }),
    ...(topic === undefined ? {} : { topic }),
    ...(from === undefined ? {} : { from: parameter('from') ?? '' }),
    ...(until === undefined ? {} : { until: parameter('until') ?? '' }),
  };

  const where: Prisma.ForumAuditEventWhereInput = {
    ...(topic === undefined ? {} : { chatId: topic }),
    ...(capacity === undefined ? {} : { capacity }),
    ...(action === undefined ? {} : { action }),
    ...(person === undefined
      ? {}
      : {
          OR: [
            { actorName: { contains: person, mode: 'insensitive' } },
            { delegatedByName: { contains: person, mode: 'insensitive' } },
          ],
        }),
    ...(from === undefined && until === undefined
      ? {}
      : {
          createdAt: {
            ...(from === undefined ? {} : { gte: from }),
            ...(until === undefined ? {} : { lt: until }),
          },
        }),
  };

  const [events, topics] = await Promise.all([
    prisma.forumAuditEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PROTOCOL_PAGE_SIZE + 1,
      ...(before === undefined ? {} : { cursor: { id: before }, skip: 1 }),
    }),
    prisma.chat.findMany({
      where: { type: 'FORUM' },
      select: { uuid: true, name: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  return (
    <ProtocolPage
      viewProperties={viewProperties}
      title={title[locale]}
      intro={intro[locale]}
      route={`${adminRoute}/forum-protocol`}
      filters={filters}
      tabs={{
        name: 'capacity',
        options: CAPACITIES.map((value) => ({ value, label: forumCapacityLabel[value][locale] })),
      }}
      fields={[
        { name: 'person', type: 'text', label: protocolTexts.person[locale] },
        {
          name: 'action',
          type: 'select',
          label: protocolTexts.what[locale],
          options: actions.map((value) => ({ value, label: actionLabel[value][locale] })),
        },
        {
          name: 'topic',
          type: 'select',
          label: labels.topic[locale],
          options: topics.map(({ uuid, name }) => ({ value: uuid, label: name })),
        },
        { name: 'from', type: 'day', label: protocolTexts.from[locale] },
        { name: 'until', type: 'day', label: protocolTexts.until[locale] },
      ]}
      entries={events.slice(0, PROTOCOL_PAGE_SIZE).map((event) => toProtocolEntry(event, locale))}
      hasOlder={events.length > PROTOCOL_PAGE_SIZE}
      before={before}
    />
  );
}
