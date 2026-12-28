const MINUTES_PER_DAY = 1440;

/** `HH:mm - HH:mm`, as the CMS stores a slot of the programme and the hours a place is open. */
const TIME_RANGE = /^\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})\s*$/;

/**
 * Start and end of a range in minutes from midnight. One that runs past midnight, like
 * "22:00 - 02:00", ends after 1440. `undefined` for anything else, e.g. a draft the CMS never
 * checked or a time without an end.
 */
export const parseTimeRange = (time: unknown): { start: number; end: number } | undefined => {
  if (typeof time !== 'string') return undefined;
  const match = TIME_RANGE.exec(time);
  if (match === null) return undefined;
  const [startHour = 0, startMinute = 0, endHour = 0, endMinute = 0] = match.slice(1).map(Number);
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  return { start, end: end < start ? end + MINUTES_PER_DAY : end };
};

/** `1215` -> `"20:15"`. Minutes past midnight wrap, so 24:10 reads "00:10". */
export const formatMinutes = (minutes: number): string => {
  const ofDay = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(ofDay / 60)).padStart(2, '0')}:${String(ofDay % 60).padStart(2, '0')}`;
};

/** The day `days` after `dayKey`, both as `YYYY-MM-DD`; a negative number goes back. */
export const addDays = (dayKey: string, days: number): string => {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
