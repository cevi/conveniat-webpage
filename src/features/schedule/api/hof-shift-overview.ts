import { listAvpHoefe } from '@/features/payload-cms/payload-cms/access-rules/accessible-hoefe';
import type { CampDay } from '@/features/payload-cms/payload-cms/utils/hof-shift-quotas';
import {
  countShiftEnrolments,
  listHofEnrolments,
  listLeadersWithoutShift,
  listQuotaShifts,
  loadQuotas,
} from '@/features/payload-cms/payload-cms/utils/hof-shift-quotas';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('schedule:hof-shifts');

/** One person of the Hof on one shift, as the AVP sees them. */
export interface HofShiftPerson {
  /** the app's user, since two people can carry the same name */
  personId: string;
  name: string;
  shiftId: string;
  shiftTitle: string;
  time: string;
  /** ISO timestamp of the enrolment */
  enrolledAt: string;
  /** what the Schichtleitung marked, `null` until they did */
  attendance: 'PRESENT' | 'ABSENT' | null;
}

/** A Schichteinsatz that still takes helpers. */
export interface OpenShift {
  id: string;
  title: string;
  time: string;
  /** absent when the shift takes any number of helpers */
  placesLeft?: number;
}

/** One camp day of a Hof: what it should take on and who of it enrolled. */
export interface HofShiftDay {
  day: CampDay;
  /** absent on a day the Helferpool set no quota for */
  quota?: number;
  /** the enrolments that count: everyone enrolled, less those marked absent */
  enrolled: number;
  people: HofShiftPerson[];
  /** the shifts of the day with a free place, only on a day the Hof has not reached its quota */
  openShifts: OpenShift[];
}

export interface HofShiftOverview {
  /** the Höfe the user is AVP of; empty for everybody else, who sees no "Mein Hof" */
  hoefe: { id: string; name: string }[];
  /** the Hof shown, absent when the user is AVP of none */
  hofId?: string;
  days: HofShiftDay[];
  /** the Leitende of the Hof who are enrolled in no shift, absent when there is no Hof */
  leadersWithoutShift?: { id: string; name: string }[];
}

/**
 * What the AVP of a Hof sees of its Schichteinsätze: per camp day the quota the Helferpool set,
 * how many enrolments of people of the Hof count towards it, and who enrolled for which shift
 * and when, where there are places left, and which Leitende have no shift yet. A person who is AVP of several Höfe picks one; anyone else gets no Hof at all.
 */
export const getHofShiftOverview = async (
  user: HitobitoNextAuthUser,
  requestedHofId?: string,
): Promise<HofShiftOverview> => {
  const payload = await getPayload({ config });
  const hoefe = await listAvpHoefe(payload, user);
  const hof = hoefe.find((entry) => entry.id === requestedHofId) ?? hoefe[0];
  if (hof === undefined) return { hoefe: [], days: [] };

  const [shifts, quotas, enrolments] = await Promise.all([
    listQuotaShifts(payload),
    loadQuotas([hof.id]),
    listHofEnrolments([hof.id]),
  ]);
  const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
  const quotaOfDay = quotas.get(hof.id) ?? new Map<CampDay, number>();

  const days = new Map<CampDay, HofShiftDay>();
  const dayEntry = (day: CampDay): HofShiftDay => {
    const existing = days.get(day);
    if (existing !== undefined) return existing;
    const quota = quotaOfDay.get(day);
    const entry: HofShiftDay = {
      day,
      ...(quota === undefined ? {} : { quota }),
      enrolled: 0,
      people: [],
      openShifts: [],
    };
    days.set(day, entry);
    return entry;
  };
  for (const day of quotaOfDay.keys()) dayEntry(day);
  for (const enrolment of enrolments) {
    const shift = shiftById.get(enrolment.shiftId);
    // an enrolment of a shift deleted since counts for nothing
    if (shift === undefined) continue;
    const entry = dayEntry(shift.day);
    // a no-show the Schichtleitung marked no longer counts for the Hof; an unmarked enrolment
    // still does, so a Schichtleitung that never marks does not empty the Hof's day
    if (enrolment.attendance !== 'ABSENT') entry.enrolled += 1;
    entry.people.push({
      personId: enrolment.userId,
      name: enrolment.userName,
      shiftId: shift.id,
      shiftTitle: shift.title,
      time: shift.time,
      enrolledAt: enrolment.createdAt.toISOString(),
      attendance: enrolment.attendance,
    });
  }
  for (const entry of days.values()) {
    entry.people.sort((a, b) => {
      const byTime = a.time.localeCompare(b.time);
      return byTime === 0 ? a.name.localeCompare(b.name) : byTime;
    });
  }

  const enrolledUserIds = [
    ...new Set(
      enrolments.filter(({ shiftId }) => shiftById.has(shiftId)).map(({ userId }) => userId),
    ),
  ];
  const isShort = (day: CampDay): boolean => {
    const entry = days.get(day);
    return entry?.quota !== undefined && entry.enrolled < entry.quota;
  };
  const candidates = shifts.filter((shift) => shift.takesEnrolments && isShort(shift.day));
  const [enrolledIn, leadersWithoutShift] = await Promise.all([
    countShiftEnrolments(candidates.map((shift) => shift.id)),
    listLeadersWithoutShift(payload, hof.id, enrolledUserIds),
  ]);
  for (const shift of candidates.toSorted((a, b) => a.time.localeCompare(b.time))) {
    const placesLeft =
      shift.places === undefined ? undefined : shift.places - (enrolledIn.get(shift.id) ?? 0);
    if (placesLeft !== undefined && placesLeft <= 0) continue;
    days.get(shift.day)?.openShifts.push({
      id: shift.id,
      title: shift.title,
      time: shift.time,
      ...(placesLeft === undefined ? {} : { placesLeft }),
    });
  }

  logger.debug('Built the Schichteinsätze of a Hof for its AVP', {
    'hof_shifts.days': days.size,
    'hof_shifts.enrolments': enrolments.length,
  });
  return {
    hoefe: hoefe.map(({ id, name }) => ({ id, name })),
    hofId: hof.id,
    days: [...days.values()].toSorted((a, b) => a.day.localeCompare(b.day)),
    leadersWithoutShift: leadersWithoutShift.map(({ ceviDatabaseId, name }) => ({
      id: ceviDatabaseId,
      name,
    })),
  };
};
