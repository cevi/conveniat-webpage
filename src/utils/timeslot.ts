/**
 * Parses a time string (e.g., "9:00" or "09:30") into minutes from midnight.
 */
export const parseTimeToMinutes = (timeString: string): number => {
  const [hours = 0, minutes = 0] = timeString.split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * `"08:00 - 12:00"` -> `{ start: 480, end: 720 }` in minutes from midnight, so that shifts and
 * schedule entries sort against each other and can be compared to the current time of day.
 *
 * A timeslot without an end (`"08:00"`) is a point in time, so it ends when it starts. A timeslot
 * we cannot parse yields `undefined` and is then treated as neither sortable nor expired, so a
 * malformed entry stays visible instead of silently disappearing from the card.
 */
export const parseTimeslot = (time: string): { start: number; end: number } | undefined => {
  const [startString, endString] = time.split(' - ').map((part) => part.trim());
  if (startString === undefined || startString === '') return undefined;

  const start = parseTimeToMinutes(startString);
  const end = endString === undefined ? start : parseTimeToMinutes(endString);
  if (Number.isNaN(start) || Number.isNaN(end)) return undefined;

  return { start, end };
};
