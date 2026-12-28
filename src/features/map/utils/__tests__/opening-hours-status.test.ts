import { openingHoursStatusOf } from '@/features/map/utils/opening-hours-status';
import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';

type OpeningHours = NonNullable<CampMapAnnotation['openingHours']>;

const daily = (...times: string[]): OpeningHours => times.map((time) => ({ time }));
/** a moment on the camp's clock in summer; 26 July 2027 is a Monday */
const campTime = (time: string, dayKey: string = '2027-07-26'): Date =>
  new Date(`${dayKey}T${time}:00+02:00`);

describe('openingHoursStatusOf', () => {
  it.each([undefined, null, []])('says nothing about a place without hours (%p)', (hours) => {
    expect(openingHoursStatusOf(hours, campTime('12:00'))).toBeUndefined();
  });

  it('says nothing where the hours cannot be read', () => {
    expect(openingHoursStatusOf(daily('08h00', 'nach Bedarf'), campTime('12:00'))).toBeUndefined();
    expect(
      openingHoursStatusOf([{ time: undefined }] as unknown as OpeningHours, campTime('12:00')),
    ).toBeUndefined();
    expect(
      openingHoursStatusOf('07:00 - 20:00' as unknown as OpeningHours, campTime('12:00')),
    ).toBeUndefined();
  });

  it.each([
    ['06:59', { isOpen: false, changesAt: { time: '07:00' } }],
    ['07:00', { isOpen: true, changesAt: { time: '20:00' } }],
    ['19:59', { isOpen: true, changesAt: { time: '20:00' } }],
    ['20:00', { isOpen: false, changesAt: { time: '07:00', dayKey: '2027-07-27' } }],
  ])('opens and closes to the minute, at %s', (time, status) => {
    expect(openingHoursStatusOf(daily('07:00 - 20:00'), campTime(time))).toEqual(status);
  });

  it('is closed between two openings of a day', () => {
    const hours = daily('17:00 - 19:00', '07:00 - 09:00');
    expect(openingHoursStatusOf(hours, campTime('08:00'))).toEqual({
      isOpen: true,
      changesAt: { time: '09:00' },
    });
    expect(openingHoursStatusOf(hours, campTime('12:00'))).toEqual({
      isOpen: false,
      changesAt: { time: '17:00' },
    });
  });

  it('takes the hours of the weekday over the daily ones', () => {
    const hours: OpeningHours = [
      { time: '07:00 - 20:00' },
      { day: 'monday', time: '10:00 - 12:00' },
    ];
    expect(openingHoursStatusOf(hours, campTime('15:00'))).toEqual({
      isOpen: false,
      changesAt: { time: '07:00', dayKey: '2027-07-27' },
    });
    expect(openingHoursStatusOf(hours, campTime('15:00', '2027-07-27'))?.isOpen).toBe(true);
  });

  it('names the day of the next opening, up to the same day next week', () => {
    const hours: OpeningHours = [{ day: 'monday', time: '10:00 - 12:00' }];
    expect(openingHoursStatusOf(hours, campTime('13:00'))).toEqual({
      isOpen: false,
      changesAt: { time: '10:00', dayKey: '2027-08-02' },
    });
  });

  it('stays open past midnight', () => {
    const hours: OpeningHours = [{ day: 'monday', time: '20:00 - 02:00' }];
    expect(openingHoursStatusOf(hours, campTime('23:00'))).toEqual({
      isOpen: true,
      changesAt: { time: '02:00' },
    });
    expect(openingHoursStatusOf(hours, campTime('01:30', '2027-07-27'))).toEqual({
      isOpen: true,
      changesAt: { time: '02:00' },
    });
    expect(openingHoursStatusOf(hours, campTime('02:00', '2027-07-27'))?.isOpen).toBe(false);
  });

  it.each(['00:00 - 00:00', '00:00 - 23:59'])('never closes with %s every day', (time) => {
    expect(openingHoursStatusOf(daily(time), campTime('23:59'))).toEqual({ isOpen: true });
    expect(openingHoursStatusOf(daily(time), campTime('00:00'))).toEqual({ isOpen: true });
  });

  it("reads the camp's clock, in summer and in winter, not the phone's", () => {
    // 05:30 UTC is 07:30 in the camp in July, and 06:30 in January
    const hours = daily('07:00 - 20:00');
    expect(openingHoursStatusOf(hours, new Date('2027-07-26T05:30:00Z'))?.isOpen).toBe(true);
    expect(openingHoursStatusOf(hours, new Date('2027-01-25T05:30:00Z'))?.isOpen).toBe(false);
    // 22:30 UTC on Sunday is already Monday in the camp
    expect(
      openingHoursStatusOf(
        [{ day: 'monday', time: '00:00 - 01:00' }],
        new Date('2027-07-25T22:30:00Z'),
      )?.isOpen,
    ).toBe(true);
  });
});
