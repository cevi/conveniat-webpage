import { parseTimeToMinutes } from '@/utils/timeslot';

/**
 * Checks if two time slots on the same date overlap.
 * Time format: "HH:MM - HH:MM" (e.g., "09:00 - 10:30")
 */
export const isOverlapping = (
  time1: string,
  date1: string,
  time2: string,
  date2: string,
): boolean => {
  if (date1 !== date2) return false;
  const [start1String, end1String] = time1.split(' - ').map((t) => t.trim());
  const [start2String, end2String] = time2.split(' - ').map((t) => t.trim());
  if (!start1String || !end1String || !start2String || !end2String) return false;

  const start1 = parseTimeToMinutes(start1String);
  const end1 = parseTimeToMinutes(end1String);
  const start2 = parseTimeToMinutes(start2String);
  const end2 = parseTimeToMinutes(end2String);

  return start1 < end2 && start2 < end1;
};

/** Whether an ISO date falls on the calendar day of `now`, in the timezone of the reader. */
export const isSameDay = (isoDate: string, now: Date): boolean => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return false;

  return (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  );
};

/** `75` -> `"01:15"`. Minutes past midnight wrap, so a step at 24:10 reads `"00:10"`. */
export const formatMinutesAsTime = (minutes: number): string => {
  const ofDay = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(ofDay / 60)).padStart(2, '0')}:${String(ofDay % 60).padStart(2, '0')}`;
};

/** `45` -> `"45 min"`, `120` -> `"2 h"`, `90` -> `"1 h 30 min"`. */
export const formatDuration = (minutes: number): string => {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
};

/**
 * The calendar day the programme files an entry under, as `YYYY-MM-DD`. The date carousel
 * groups by the same key, so "today" and the selected day cannot disagree.
 */
export const dayKeyOf = (date: Date | string): string => {
  const parsed = typeof date === 'string' ? new Date(date) : date;
  return Number.isNaN(parsed.getTime()) ? '' : (parsed.toISOString().split('T')[0] ?? '');
};
