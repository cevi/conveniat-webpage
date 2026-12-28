import type { CampScheduleEntry } from '@/features/map/utils/programme-at-place';
import { findRunningBlock } from '@/features/map/utils/programme-at-place';

const entry = (id: string, time: string, more: object = {}): CampScheduleEntry =>
  ({
    id,
    title: id,
    kind: 'program',
    timeslot: { date: '2027-07-26T00:00:00.000Z', time },
    ...more,
  }) as unknown as CampScheduleEntry;

const at = (
  hours: number,
  minutes = 0,
  dayKey = '2027-07-26',
): { dayKey: string; minutes: number } => ({
  dayKey,
  minutes: hours * 60 + minutes,
});
const none = new Set<string>();

describe('findRunningBlock', () => {
  it('finds the block from its start until its end', () => {
    const schedule = [entry('Atelier', '12:00 - 13:30')];
    expect(findRunningBlock(schedule, none, at(11, 59))).toBeUndefined();
    expect(findRunningBlock(schedule, none, at(12))?.id).toBe('Atelier');
    expect(findRunningBlock(schedule, none, at(13, 30))).toBeUndefined();
    expect(findRunningBlock(schedule, none, at(12, 0, '2027-07-27'))).toBeUndefined();
  });

  it('runs a block past midnight into the next day', () => {
    const schedule = [entry('Konzert', '22:30 - 00:30')];
    expect(findRunningBlock(schedule, none, at(23))?.id).toBe('Konzert');
    expect(findRunningBlock(schedule, none, at(0, 15, '2027-07-27'))?.id).toBe('Konzert');
    expect(findRunningBlock(schedule, none, at(0, 15))).toBeUndefined();
  });

  it("prefers the slot of the user's own Quartier, then the one that started last", () => {
    const schedule = [
      entry('Q5', '09:00 - 12:00', { quartiere: [{ id: 'q5' }] }),
      entry('Q6', '10:00 - 12:00', { quartiere: ['q6'] }),
    ];
    expect(findRunningBlock(schedule, new Set(['q5']), at(11))?.id).toBe('Q5');
    expect(findRunningBlock(schedule, none, at(11))?.id).toBe('Q6');
  });

  it('leaves out what has no page and what has no readable end', () => {
    const schedule = [
      entry('Tagwache', '07:00 - 08:00', { kind: 'fixed' }),
      entry('Offen', '07:00'),
    ];
    expect(findRunningBlock(schedule, none, at(7, 30))).toBeUndefined();
  });
});
