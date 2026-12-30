import { ACTIVE_REGISTRATION } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import type { QuotaDistributionSettings } from '@/features/payload-cms/payload-cms/utils/hof-shift-quota-formula';
import { DEFAULT_DISTRIBUTION_SETTINGS } from '@/features/payload-cms/payload-cms/utils/hof-shift-quota-formula';
import prisma from '@/lib/db/prisma';
import { CourseType } from '@/lib/prisma/enums';
import { TAKES_PLACE } from '@/utils/cancelled-entry';
import type { Payload } from 'payload';

/** A camp day as `YYYY-MM-DD`, in Zurich. */
export type CampDay = string;

/** A Schichteinsatz as the quotas see it: on which day, how many places, what it is called. */
export interface QuotaShift {
  id: string;
  title: string;
  day: CampDay;
  time: string;
  /** undefined when the shift takes any number of helpers */
  places: number | undefined;
  /** whether helpers can enrol in the app at all */
  takesEnrolments: boolean;
}

/** The Zurich calendar day a stored shift date falls on. */
export const zurichDayOf = (value: string): CampDay =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date(value));

/** A `@db.Date` column as Prisma hands it out: midnight UTC of the day. */
const dayOfDate = (value: Date): CampDay => value.toISOString().slice(0, 10);
const dateOfDay = (day: CampDay): Date => new Date(`${day}T00:00:00.000Z`);

/** Every Schichteinsatz that takes place, in German, with its Zurich day. */
export const listQuotaShifts = async (payload: Pick<Payload, 'find'>): Promise<QuotaShift[]> => {
  const { docs } = await payload.find({
    collection: 'helper-shifts',
    locale: 'de',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    where: TAKES_PLACE,
    select: { title: true, timeslot: true, participants_max: true, enable_enrolment: true },
  });
  return docs.map((shift) => ({
    id: String(shift.id),
    title: String(shift.title),
    day: zurichDayOf(shift.timeslot.date),
    time: shift.timeslot.time,
    places: typeof shift.participants_max === 'number' ? shift.participants_max : undefined,
    takesEnrolments: shift.enable_enrolment === true,
  }));
};

/** The quotas of every Hof, keyed `hofId → day → slots`. */
export const loadQuotas = async (
  hofIds?: readonly string[],
): Promise<Map<string, Map<CampDay, number>>> => {
  const rows = await prisma.hofShiftQuota.findMany({
    ...(hofIds === undefined ? {} : { where: { hofId: { in: [...hofIds] } } }),
    select: { hofId: true, day: true, slots: true },
  });
  const quotas = new Map<string, Map<CampDay, number>>();
  for (const row of rows) {
    const ofHof = quotas.get(row.hofId) ?? new Map<CampDay, number>();
    ofHof.set(dayOfDate(row.day), row.slots);
    quotas.set(row.hofId, ofHof);
  }
  return quotas;
};

/** One cell of the grid: a number sets the quota, `null` removes it. */
export interface QuotaChange {
  hofId: string;
  day: CampDay;
  slots: number | null;
  /** typed in by hand rather than spread by "Neu verteilen" */
  pinned: boolean;
}

/** The cells typed in by hand, `hofId → day → slots`, which "Neu verteilen" keeps. */
export const loadPinnedQuotas = async (): Promise<Record<string, Record<CampDay, number>>> => {
  const rows = await prisma.hofShiftQuota.findMany({
    where: { pinned: true },
    select: { hofId: true, day: true, slots: true },
  });
  const pinned: Record<string, Record<CampDay, number>> = {};
  for (const row of rows) (pinned[row.hofId] ??= {})[dayOfDate(row.day)] = row.slots;
  return pinned;
};

const SETTINGS_ID = 1;

/** How "Neu verteilen" spreads the places, the defaults until the Helferpool changed them. */
export const loadQuotaSettings = async (): Promise<QuotaDistributionSettings> => {
  const row = await prisma.hofShiftQuotaSettings.findUnique({ where: { id: SETTINGS_ID } });
  return row === null
    ? DEFAULT_DISTRIBUTION_SETTINGS
    : {
        coveragePercent: row.coveragePercent,
        weightingPercent: row.weightingPercent,
        maxPerDayPercent: row.maxPerDayPercent,
      };
};

/** Keeps the settings the last "Neu verteilen" ran with. */
export const saveQuotaSettings = async (
  settings: QuotaDistributionSettings,
  updatedBy: string | undefined,
): Promise<void> => {
  await prisma.hofShiftQuotaSettings.upsert({
    where: { id: SETTINGS_ID },
    update: { ...settings, updatedBy: updatedBy ?? null },
    create: { id: SETTINGS_ID, ...settings, updatedBy: updatedBy ?? null },
  });
};

/** Writes the changed cells of the grid in one transaction. */
export const saveQuotas = async (
  changes: readonly QuotaChange[],
  updatedBy: string | undefined,
): Promise<void> => {
  await prisma.$transaction(
    changes.map((change) => {
      const key = { hofId_day: { hofId: change.hofId, day: dateOfDay(change.day) } };
      return change.slots === null
        ? prisma.hofShiftQuota.deleteMany({
            where: { hofId: change.hofId, day: dateOfDay(change.day) },
          })
        : prisma.hofShiftQuota.upsert({
            where: key,
            update: { slots: change.slots, pinned: change.pinned, updatedBy: updatedBy ?? null },
            create: {
              hofId: change.hofId,
              day: dateOfDay(change.day),
              slots: change.slots,
              pinned: change.pinned,
              updatedBy: updatedBy ?? null,
            },
          });
    }),
  );
};

/** A shift enrolment that counts for a Hof, with what the AVP sees of it. */
export interface HofEnrolment {
  hofId: string;
  shiftId: string;
  userId: string;
  userName: string;
  createdAt: Date;
  /** what the Schichtleitung marked, `null` until they did */
  attendance: 'PRESENT' | 'ABSENT' | null;
}

/** The shift enrolments that count for the given Höfe, or for any Hof without a filter. */
export const listHofEnrolments = async (hofIds?: readonly string[]): Promise<HofEnrolment[]> => {
  const rows = await prisma.enrollment.findMany({
    where: {
      courseType: CourseType.SHIFT,
      hofId: hofIds === undefined ? { not: null } : { in: [...hofIds] },
    },
    select: {
      hofId: true,
      courseId: true,
      userId: true,
      createdAt: true,
      attendance: true,
      user: { select: { name: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  return rows.flatMap((row) =>
    row.hofId === null
      ? []
      : [
          {
            hofId: row.hofId,
            shiftId: row.courseId,
            userId: row.userId,
            userName: row.user.name,
            createdAt: row.createdAt,
            attendance: row.attendance,
          },
        ],
  );
};

/** The role a person holds in a Hof-Lager event as a child, which is no Leitende/r. */
const isParticipantRole = (roleType: string): boolean => roleType.endsWith('::Participant');

/** A Leitende/r registered for the camp of a Hof. */
export interface HofLeader {
  /** the person's id in Cevi.DB */
  ceviDatabaseId: string;
  /** "Vorname Nachname v/o Ceviname" */
  name: string;
}

const leaderName = (participant: {
  firstName?: string | null;
  lastName?: string | null;
  nickname?: string | null;
  fullName: string;
}): string => {
  const name = [participant.firstName, participant.lastName].filter(Boolean).join(' ');
  if (name === '') return participant.fullName;
  const nickname = participant.nickname ?? '';
  return nickname === '' ? name : `${name} v/o ${nickname}`;
};

/**
 * The Leitende of each Hof, `hofId → Leitende`: everyone the billing synced from the Hof's
 * Hof-Lager events with any role but Teilnehmende, whose registration still counts. Only their
 * ids and names leave the billing data.
 */
export const listHofLeaders = async (
  payload: Pick<Payload, 'find'>,
  hoefe: readonly { id: string; eventIds: readonly string[] }[],
): Promise<Map<string, HofLeader[]>> => {
  const hofOfEvent = new Map(
    hoefe.flatMap((hof) => hof.eventIds.map((eventId) => [eventId, hof.id] as const)),
  );
  const leaders = new Map<string, HofLeader[]>(hoefe.map((hof) => [hof.id, []]));
  if (hofOfEvent.size === 0) return leaders;
  const { docs } = await payload.find({
    collection: 'bill-participants',
    // the same rule as the bills: a registration the sync found gone is `removed`, still active
    where: { and: [{ eventId: { in: [...hofOfEvent.keys()] } }, ACTIVE_REGISTRATION] },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: {
      eventId: true,
      roleType: true,
      userId: true,
      firstName: true,
      lastName: true,
      nickname: true,
      fullName: true,
    },
  });
  // a person in two events of one Hof counts once
  const seen = new Set<string>();
  for (const participant of docs) {
    const hofId = hofOfEvent.get(participant.eventId);
    if (hofId === undefined) continue;
    if (isParticipantRole(participant.roleType ?? '')) continue;
    const key = `${hofId} ${participant.userId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    leaders.get(hofId)?.push({ ceviDatabaseId: participant.userId, name: leaderName(participant) });
  }
  return leaders;
};

/** How many Leitende each Hof has, `hofId → count`, see `listHofLeaders`. */
export const countHofLeaders = async (
  payload: Pick<Payload, 'find'>,
  hoefe: readonly { id: string; eventIds: readonly string[] }[],
): Promise<Map<string, number>> => {
  const leaders = await listHofLeaders(payload, hoefe);
  return new Map([...leaders].map(([hofId, people]) => [hofId, people.length]));
};

/**
 * The Leitende of a Hof none of whose enrolments is among the given users: whom the AVP can
 * still ask. An enrolment names the app's user, a registration the person in Cevi.DB.
 */
export const listLeadersWithoutShift = async (
  payload: Pick<Payload, 'find'>,
  hofId: string,
  enrolledUserIds: readonly string[],
): Promise<HofLeader[]> => {
  const [{ docs: hoefe }, { docs: enrolled }] = await Promise.all([
    payload.find({
      collection: 'hoefe',
      where: { id: { equals: hofId } },
      depth: 0,
      limit: 1,
      pagination: false,
      overrideAccess: true,
      select: { events: true },
    }),
    payload.find({
      collection: 'users',
      where: { id: { in: [...enrolledUserIds] } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      select: { cevi_db_uuid: true },
    }),
  ]);
  const eventIds = (hoefe[0]?.events ?? []).map((event) => event.eventId);
  const leaders = await listHofLeaders(payload, [{ id: hofId, eventIds }]);
  const enrolledIds = new Set(enrolled.map((user) => String(user.cevi_db_uuid)));
  return (leaders.get(hofId) ?? [])
    .filter((leader) => !enrolledIds.has(leader.ceviDatabaseId))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'de'));
};

/** How many people are enrolled in each of the shifts, whatever their Hof. */
export const countShiftEnrolments = async (
  shiftIds: readonly string[],
): Promise<Map<string, number>> => {
  const rows = await prisma.enrollment.groupBy({
    by: ['courseId'],
    where: { courseType: CourseType.SHIFT, courseId: { in: [...shiftIds] } },
    _count: { courseId: true },
  });
  return new Map(rows.map((row) => [row.courseId, row._count.courseId]));
};
