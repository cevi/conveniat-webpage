/**
 * @jest-environment jsdom
 */

import { useSchedule } from '@/features/schedule/hooks/use-schedule';
import { dayKeyOf } from '@/features/schedule/utils/time-utils';
import { renderHook } from '@testing-library/react';

let search = '';
jest.mock('next/navigation', () => ({
  usePathname: (): string => '/app/schedule',
  useSearchParams: (): URLSearchParams => new URLSearchParams(search),
}));

const entries = ['2027-07-27', '2027-07-28', '2027-07-29'].map((day) => ({
  timeslot: { date: `${day}T00:00:00.000Z` },
}));

/** The day the programme opens on at `now`, Europe/Zurich being two hours ahead of UTC. */
const openingDayAt = (now: string): string => {
  jest.setSystemTime(new Date(now));
  const { result } = renderHook(() => useSchedule(entries));
  return dayKeyOf(result.current.currentDate);
};

describe('useSchedule', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    search = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens on today during the camp', () => {
    expect(openingDayAt('2027-07-28T13:00:00Z')).toBe('2027-07-28');
  });

  it('opens on the new day after midnight on the camp clock, while UTC is still on the old one', () => {
    expect(openingDayAt('2027-07-28T22:30:00Z')).toBe('2027-07-29');
  });

  it('opens on the first day before the camp', () => {
    expect(openingDayAt('2027-07-01T10:00:00Z')).toBe('2027-07-27');
  });

  it('opens on the day in the address over today', () => {
    search = 'date=2027-07-27';
    expect(openingDayAt('2027-07-28T13:00:00Z')).toBe('2027-07-27');
  });

  it('opens on today when the day in the address has no programme', () => {
    search = 'date=2027-08-15';
    expect(openingDayAt('2027-07-28T13:00:00Z')).toBe('2027-07-28');
  });
});
