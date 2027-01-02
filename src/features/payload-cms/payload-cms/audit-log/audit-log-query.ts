import {
  AUDIT_ACTIONS,
  AUDIT_AREAS,
  type AuditAction,
  type AuditArea,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import prisma from '@/lib/db/prisma';
import type { AuditEvent, Prisma } from '@/lib/prisma/client';

/** What the page is filtered by, as its address and the address of the export name it. */
export interface AuditLogFilters {
  area?: AuditArea;
  action?: AuditAction;
  person?: string;
  target?: string;
  from?: string;
  until?: string;
}

const isDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** The moment a day starts in Switzerland, `later` days after the one given. */
export const startOfSwissDay = (day: string, later = 0): Date => {
  const start = new Date(`${day}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + later);
  // midnight UTC is one or two in the morning there, and the clocks change only after that
  const hour = Number(
    start.toLocaleString('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hour12: false }),
  );
  start.setUTCHours(start.getUTCHours() - hour);
  return start;
};

/** Reads the filters out of an address, leaving out what is empty or not a filter. */
export const parseAuditLogFilters = (
  parameter: (name: string) => string | undefined,
): AuditLogFilters => {
  const text = (name: string): string | undefined => {
    const value = parameter(name)?.trim();
    return value === '' ? undefined : value;
  };
  const area = AUDIT_AREAS.find((value) => value === parameter('area'));
  const action = AUDIT_ACTIONS.find((value) => value === parameter('action'));
  const person = text('person');
  const target = text('target');
  const from = text('from');
  const until = text('until');
  return {
    ...(area === undefined ? {} : { area }),
    ...(action === undefined ? {} : { action }),
    ...(person === undefined ? {} : { person }),
    ...(target === undefined ? {} : { target }),
    ...(from !== undefined && isDate(from) ? { from } : {}),
    ...(until !== undefined && isDate(until) ? { until } : {}),
  };
};

export const toAuditEventWhere = ({
  area,
  action,
  person,
  target,
  from,
  until,
}: AuditLogFilters): Prisma.AuditEventWhereInput => ({
  ...(area === undefined ? {} : { area }),
  ...(action === undefined ? {} : { action }),
  ...(person === undefined ? {} : { actorName: { contains: person, mode: 'insensitive' } }),
  // a person is the target of an entry, or one of the people a list, a page or a procedure showed
  ...(target === undefined
    ? {}
    : { OR: [{ targetId: target }, { details: { path: ['ids'], array_contains: [target] } }] }),
  ...(from === undefined && until === undefined
    ? {}
    : {
        createdAt: {
          ...(from === undefined ? {} : { gte: startOfSwissDay(from) }),
          ...(until === undefined ? {} : { lt: startOfSwissDay(until, 1) }),
        },
      }),
});

/** One page of the log, newest first, starting after the entry `before`. */
export const findAuditEvents = async (
  where: Prisma.AuditEventWhereInput,
  take: number,
  before?: string,
): Promise<AuditEvent[]> =>
  prisma.auditEvent.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
    ...(before === undefined ? {} : { cursor: { id: before }, skip: 1 }),
  });

/** The names of the people a list of entries is about; an entry itself holds their id alone. */
export const findTargetUserNames = async (
  events: readonly Pick<AuditEvent, 'entity' | 'targetId'>[],
): Promise<Map<string, string>> => {
  const ids = events.flatMap(({ entity, targetId }) =>
    entity === 'collections/users' && targetId !== null ? [targetId] : [],
  );
  if (ids.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { uuid: { in: [...new Set(ids)] } },
    select: { uuid: true, name: true },
  });
  return new Map(users.map((user) => [user.uuid, user.name]));
};
