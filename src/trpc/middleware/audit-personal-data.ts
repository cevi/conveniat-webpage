import { getRolesOfGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type {
  AuditArea,
  NewAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { isFirstRead } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import type { PRISMA_MODEL_PERSONAL_DATA } from '@/features/payload-cms/payload-cms/audit-log/personal-data';
import {
  queueAuditEvent,
  recordFailOpen,
  requestOriginOf,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { recordDeniedAccess } from '@/features/payload-cms/payload-cms/audit-log/record-denied-access';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';
import { headers } from 'next/headers';
import { createHash } from 'node:crypto';

type PrismaModel = keyof typeof PRISMA_MODEL_PERSONAL_DATA;

/** How a procedure that shows other people is recorded. */
export interface ProcedureAudit {
  /** the models of Postgres it shows people from, see `PRISMA_MODEL_PERSONAL_DATA` */
  models: readonly PrismaModel[];
  /**
   * Where the ids of the people are in the answer: `items[].senderId` takes `senderId` of every
   * entry of `items`, a path starting with `[]` the entries of an answer that is a list.
   */
  people?: readonly string[];
  /** what the ids are, when they are not users: the documents of a collection */
  idsOf?: 'bill-participants';
  area?: Extract<AuditArea, 'people' | 'chat'>;
  /** recorded even when the answer holds no ids, because it shows names alone */
  always?: true;
  /** the procedure writes its own entry with what it read; here only its refusals are recorded */
  recordsItself?: true;
}

const CHAT_MESSAGES = ['Message', 'MessageContent', 'MessageReaction', 'MessageEvent'] as const;
const MESSAGE_PEOPLE = ['senderId', 'reactions[].userId', 'threadSummary.repliers[].id'];
const LOAN_PEOPLE = ['loans[].personId', 'loans[].createdById'];

/**
 * The procedures that show somebody other people's data. Each read is an entry: one per answer,
 * with the ids of the people it showed. Those that show only the caller's own data, public
 * content or counts are missing on purpose. A new procedure that shows people goes in here.
 */
export const PERSONAL_DATA_PROCEDURES: Readonly<Record<string, ProcedureAudit>> = {
  'chat.contacts': { models: ['User', 'AddressBookEntry'], people: ['[].userId'] },
  'chat.chats': {
    models: ['Chat', 'ChatMembership', ...CHAT_MESSAGES],
    area: 'chat',
    people: ['[].partner.userId', '[].lastMessage.senderId'],
  },
  'chat.hiddenChats': {
    models: ['Chat', 'ChatMembership', ...CHAT_MESSAGES],
    area: 'chat',
    people: ['[].partner.userId', '[].lastMessage.senderId'],
  },
  'chat.chatDetails': {
    models: ['Chat', 'ChatMembership', ...CHAT_MESSAGES],
    area: 'chat',
    people: ['messages[].senderId', 'owners[].id', 'heroes[].id', 'partner.id'],
  },
  'chat.getChatMemberList': { models: ['ChatMembership'], area: 'chat', people: ['items[].id'] },
  'chat.infiniteMessages': {
    models: [...CHAT_MESSAGES],
    area: 'chat',
    people: MESSAGE_PEOPLE.map((path) => `items[].${path}`),
  },
  'chat.getMessagesAfter': {
    models: [...CHAT_MESSAGES],
    area: 'chat',
    people: MESSAGE_PEOPLE.map((path) => `items[].${path}`),
  },
  'chat.getMessage': { models: [...CHAT_MESSAGES], area: 'chat', people: MESSAGE_PEOPLE },

  'forum.getForumPostList': { models: ['ForumPost'], area: 'chat', people: ['items[].author.id'] },
  'forum.getForumPinnedPostList': { models: ['ForumPost'], area: 'chat', people: ['[].author.id'] },
  'forum.getForumPostSuggestionList': {
    models: ['ForumPost'],
    area: 'chat',
    people: ['[].author.id'],
  },
  'forum.getForumPostMapList': { models: ['ForumPost'], area: 'chat', people: ['[].author.id'] },
  'forum.getForumPost': {
    models: ['ForumPost', 'ForumPostAssignment'],
    area: 'chat',
    people: ['author.id', 'claim.by.id', 'assignments[].assignee.id'],
  },
  'forum.getForumAssigneeList': { models: ['User'], area: 'chat', people: ['[].id'] },
  'forum.getForumZentraleList': {
    models: ['ForumPost', 'ForumFlag'],
    area: 'chat',
    people: ['items[].author.id', 'items[].claimedBy.id'],
  },
  'forum.getForumTodoList': {
    models: ['ForumPost', 'ForumFlag'],
    area: 'chat',
    people: ['flagged', 'conversations', 'waiting', 'mine'].flatMap((list) => [
      `${list}[].author.id`,
      `${list}[].claimedBy.id`,
    ]),
  },
  'forum.getForumRessortList': { models: ['User'], area: 'chat', always: true },
  'forum.getForumProtocolList': {
    models: ['ForumAuditEvent', 'ForumRemoval'],
    area: 'chat',
    always: true,
  },

  'admin.getChatList': {
    models: ['Chat', 'ChatMembership'],
    area: 'chat',
    people: ['chats[].members[].uuid'],
  },
  'admin.listAlertChats': {
    models: ['Chat', ...CHAT_MESSAGES],
    area: 'chat',
    people: ['[].lastMessage.senderId'],
    always: true,
  },
  'admin.getChatMessages': {
    models: [...CHAT_MESSAGES],
    area: 'chat',
    people: ['messages[].senderId'],
  },
  'admin.getAlertReporter': { models: ['User', 'EmergencyPhoneNumber'], recordsItself: true },
  'admin.searchUsers': { models: ['User'], people: ['[].id'] },

  'presence.listPresentUsers': { models: ['PresenceLog', 'User'], people: ['users[].uuid'] },
  'pushTracking.getPushDeviceList': { models: ['User'], always: true },
  'pushTracking.getRecentLogs': { models: ['PushNotificationLog'], people: ['items[].userId'] },

  'schedule.getCourseStatus': { models: ['Enrollment'], people: ['participants[].uuid'] },
  'shifts.getShiftStatus': { models: ['Enrollment'], people: ['participants[].uuid'] },
  'shifts.getShiftRoster': { models: ['Enrollment', 'User'], people: ['entries[].userId'] },
  'shifts.searchWalkInCandidates': { models: ['User'], people: ['[].userId'] },
  'shifts.getHofShiftOverview': { models: ['Enrollment'], people: ['days[].people[].personId'] },

  'material.getLoan': {
    models: ['MaterialLoan'],
    people: ['person.uuid', 'personId', 'createdById'],
  },
  'material.getItem': {
    models: ['MaterialLoan'],
    people: ['openLoans[].personId', 'openLoans[].createdById'],
  },
  'material.searchPersonList': { models: ['User'], people: ['[].uuid'] },
  'material.getHolderList': { models: ['MaterialLoan', 'User'], people: ['people[].uuid'] },
  'material.getOpenLoansForHolder': { models: ['MaterialLoan'], people: LOAN_PEOPLE },
  'material.getCounterQueue': {
    models: ['MaterialLoan'],
    people: ['requests', 'pickups', 'later', 'returns'].flatMap((list) =>
      LOAN_PEOPLE.map((path) => `${list}[].${path}`),
    ),
  },
  'material.getDashboard': {
    models: ['MaterialLoan', 'MaterialIncident'],
    people: [
      ...['requests', 'announced', 'pickups'].flatMap((list) =>
        LOAN_PEOPLE.map((path) => `${list}[].${path}`),
      ),
      'overdue[].personId',
      'incidents[].reportedById',
    ],
  },

  'wristband.getHofWristbandList': {
    models: [],
    people: ['people[].registrationId'],
    idsOf: 'bill-participants',
  },
  'wristband.getWristbandCard': { models: [], people: ['safety.avps[].userId'], always: true },
  'wristband.identifyWristband': { models: [], always: true },

  'hofDashboard.getHofDashboard': { models: [], always: true },
  'hofDashboard.getRegionOverviewList': { models: [], always: true },
  'hofDashboard.getAuditLogList': { models: [], always: true },
  'hofDashboard.getMaterialOrderList': { models: [], always: true },
};

/** Most people an entry names; `count` has them all. */
const MAX_IDS = 1000;

/** Takes the values at a path like `items[].reactions[].userId`. */
export const valuesAt = (value: unknown, path: string): unknown[] => {
  const steps = path.split('.').flatMap((step) => {
    if (step === '[]') return ['[]'];
    return step.endsWith('[]') ? [step.slice(0, -2), '[]'].filter(Boolean) : [step];
  });
  let current: unknown[] = [value];
  for (const step of steps) {
    current = current.flatMap((entry): unknown[] => {
      if (step === '[]') return Array.isArray(entry) ? (entry as unknown[]) : [];
      if (typeof entry !== 'object' || entry === null) return [];
      return [(entry as Record<string, unknown>)[step]];
    });
  }
  return current;
};

/** The ids of the people an answer shows, each once. */
export const peopleIn = (data: unknown, paths: readonly string[]): string[] => [
  ...new Set(
    paths.flatMap((path) =>
      valuesAt(data, path).filter(
        (value): value is string => typeof value === 'string' && value !== '' && value !== 'system',
      ),
    ),
  ),
];

/** What a call is about, from the ids it was sent: a chat, a post, a person, a Hof. */
const TARGET_INPUTS = ['chatId', 'postId', 'userId', 'personId', 'hofId', 'shiftId', 'loanId'];

const targetOf = (input: unknown): string | undefined => {
  if (typeof input !== 'object' || input === null) return undefined;
  for (const key of TARGET_INPUTS) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === 'string' && value !== '') return value;
  }
  return undefined;
};

const ACCESS_ERRORS = new Set(['UNAUTHORIZED', 'FORBIDDEN']);

type ProcedureOutcome =
  { ok: true; data?: unknown } | { ok: false; error: { code: string; message: string } };

/** The headers of the request, where there is one; the procedures called by a page have them. */
const requestHeaders = async (): Promise<Pick<Headers, 'get'> | undefined> => {
  try {
    return await headers();
  } catch {
    return undefined;
  }
};

/** The person of a session and where their request came from, as an entry of the app keeps them. */
export const appAuditActorOf = async (
  user: HitobitoNextAuthUser | undefined,
): Promise<Pick<NewAuditEvent, 'actorId' | 'actorName' | 'actorRoles' | 'channel' | 'origin'>> => ({
  actorId: user?.uuid ?? null,
  actorName: user?.name ?? '',
  actorRoles: getRolesOfGroups(user?.group_ids ?? []),
  channel: 'app',
  origin: requestOriginOf(await requestHeaders()),
});

/**
 * Records the calls of the procedures in {@link PERSONAL_DATA_PROCEDURES}: what an answer showed
 * and whom the rules refused. The same answer to the same person within the hour is one entry,
 * because it shows nobody new. Never slows the call down nor fails it: entries are written later.
 *
 * A plain function, like `traceProcedure`, because `@/trpc/init` applies it to every procedure.
 */
export const auditProcedure = async <TOutcome extends ProcedureOutcome>({
  path,
  user,
  getRawInput,
  next,
  procedures = PERSONAL_DATA_PROCEDURES,
}: {
  path: string;
  user: HitobitoNextAuthUser | undefined;
  getRawInput: () => Promise<unknown>;
  next: () => Promise<TOutcome>;
  procedures?: Readonly<Record<string, ProcedureAudit>>;
}): Promise<TOutcome> => {
  const result = await next();
  const audit = procedures[path];
  if (audit === undefined) return result;
  await recordFailOpen(audit.area ?? 'people', `app/${path}`, () =>
    recordCall(path, audit, user, getRawInput, result),
  );
  return result;
};

const recordCall = async (
  path: string,
  audit: ProcedureAudit,
  user: HitobitoNextAuthUser | undefined,
  getRawInput: () => Promise<unknown>,
  result: ProcedureOutcome,
): Promise<void> => {
  const isRefused = !result.ok && ACCESS_ERRORS.has(result.error.code);
  if (!result.ok && !isRefused) return;
  if (result.ok && audit.recordsItself === true) return;

  const targetId = targetOf(await getRawInput().catch(() => {}));
  const event: NewAuditEvent = {
    ...(await appAuditActorOf(user)),
    area: audit.area ?? 'people',
    action: 'listed',
    entity: `app/${path}`,
    ...(targetId === undefined ? {} : { targetId }),
  };

  if (!result.ok) {
    await recordDeniedAccess({ ...event, details: { error: result.error.code } });
    return;
  }

  const ids = peopleIn(result.data, audit.people ?? []);
  if (ids.length === 0 && audit.always !== true) return;
  const shown = createHash('sha256')
    .update(`${targetId ?? ''}:${ids.toSorted().join(',')}`)
    .digest('hex');
  if (!(await isFirstRead(event.actorId ?? event.origin?.ip ?? null, `${event.entity}:${shown}`)))
    return;
  queueAuditEvent({
    ...event,
    details: {
      count: ids.length,
      ids: ids.slice(0, MAX_IDS),
      ...(audit.idsOf === undefined ? {} : { operation: audit.idsOf }),
    },
  });
};
