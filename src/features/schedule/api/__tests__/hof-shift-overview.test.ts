jest.mock('@payload-config', () => ({ default: {} }), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn().mockResolvedValue({}) }));

const mockListAvpHoefe = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/access-rules/accessible-hoefe', () => ({
  listAvpHoefe: (...arguments_: unknown[]): unknown => mockListAvpHoefe(...arguments_),
}));

const mockShifts = jest.fn();
const mockQuotas = jest.fn();
const mockEnrolments = jest.fn();
const mockCounts = jest.fn();
const mockLeaders = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/hof-shift-quotas', () => ({
  listQuotaShifts: (): unknown => mockShifts(),
  loadQuotas: (hofIds: string[]): unknown => mockQuotas(hofIds),
  countShiftEnrolments: (ids: string[]): unknown => mockCounts(ids),
  listLeadersWithoutShift: (_: unknown, hofId: string, userIds: string[]): unknown =>
    mockLeaders(hofId, userIds),
  listHofEnrolments: (hofIds: string[]): unknown => mockEnrolments(hofIds),
}));

import { getHofShiftOverview } from '@/features/schedule/api/hof-shift-overview';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';

const avp = { uuid: 'avp-1' } as HitobitoNextAuthUser;
const USTER = { id: 'uster', name: 'Cevi Uster' };
const ZUERI = { id: 'zueri', name: 'Züri 11' };

const enrolment = (
  shiftId: string,
  userName: string,
  createdAt: string,
  attendance: 'PRESENT' | 'ABSENT' | null = null,
): Record<string, unknown> => ({
  hofId: 'uster',
  shiftId,
  userId: userName,
  userName,
  createdAt: new Date(createdAt),
  attendance,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockCounts.mockResolvedValue(new Map());
  mockLeaders.mockResolvedValue([]);
  mockShifts.mockResolvedValue([
    {
      id: 'abwasch',
      title: 'Abwasch',
      day: '2027-07-26',
      time: '18:30 - 21:00',
      places: 6,
      takesEnrolments: true,
    },
    {
      id: 'verkehr',
      title: 'Verkehrsdienst',
      day: '2027-07-26',
      time: '09:00 - 12:00',
      places: 4,
      takesEnrolments: true,
    },
    {
      id: 'infostand',
      title: 'Infostand',
      day: '2027-07-27',
      time: '15:00 - 18:00',
      places: 2,
      takesEnrolments: true,
    },
  ]);
  mockQuotas.mockResolvedValue(
    new Map([
      [
        'uster',
        new Map([
          ['2027-07-26', 3],
          ['2027-07-28', 2],
        ]),
      ],
    ]),
  );
  mockEnrolments.mockResolvedValue([
    enrolment('abwasch', 'Mira v/o Pixel', '2027-06-12T12:32:00Z'),
    enrolment('verkehr', 'Lucas v/o Fuchs', '2027-06-20T08:00:00Z'),
    enrolment('infostand', 'Jolien', '2027-07-01T19:00:00Z'),
    enrolment('deleted-shift', 'Ghost', '2027-07-02T19:00:00Z'),
  ]);
});

describe('what the AVP sees of their Hof', () => {
  it('shows nothing to someone who is AVP of no Hof', async () => {
    mockListAvpHoefe.mockResolvedValue([]);

    await expect(getHofShiftOverview(avp)).resolves.toEqual({ hoefe: [], days: [] });
    expect(mockEnrolments).not.toHaveBeenCalled();
  });

  it('counts the enrolments of each day against its quota, with who enrolled when', async () => {
    mockListAvpHoefe.mockResolvedValue([USTER]);

    const overview = await getHofShiftOverview(avp);

    expect(overview.hofId).toBe('uster');
    expect(overview.days.map(({ day, quota, enrolled }) => ({ day, quota, enrolled }))).toEqual([
      { day: '2027-07-26', quota: 3, enrolled: 2 },
      // a day with enrolments and no quota still shows who comes
      { day: '2027-07-27', enrolled: 1 },
      // a day with a quota and nobody yet shows what is missing
      { day: '2027-07-28', quota: 2, enrolled: 0 },
    ]);
    // the earlier shift of the day first, with the enrolment time
    expect(overview.days[0]?.people).toEqual([
      expect.objectContaining({ name: 'Lucas v/o Fuchs', shiftTitle: 'Verkehrsdienst' }),
      expect.objectContaining({ name: 'Mira v/o Pixel', enrolledAt: '2027-06-12T12:32:00.000Z' }),
    ]);
  });

  it('shows the chosen one of several Höfe, and never a Hof the user is not AVP of', async () => {
    mockListAvpHoefe.mockResolvedValue([USTER, ZUERI]);

    const chosen = await getHofShiftOverview(avp, 'zueri');
    const foreign = await getHofShiftOverview(avp, 'cevi-bern');

    expect(chosen.hofId).toBe('zueri');
    expect(foreign.hofId).toBe('uster');
    expect(mockEnrolments).not.toHaveBeenCalledWith(['cevi-bern']);
  });

  it('stops counting someone the Schichtleitung marked as missing, and shows who came', async () => {
    mockListAvpHoefe.mockResolvedValue([USTER]);
    mockEnrolments.mockResolvedValue([
      enrolment('abwasch', 'Mira v/o Pixel', '2027-06-12T12:32:00Z', 'PRESENT'),
      enrolment('verkehr', 'Lucas v/o Fuchs', '2027-06-20T08:00:00Z', 'ABSENT'),
    ]);

    const overview = await getHofShiftOverview(avp);

    expect(overview.days[0]).toEqual(
      expect.objectContaining({
        enrolled: 1,
        people: [
          expect.objectContaining({ name: 'Lucas v/o Fuchs', attendance: 'ABSENT' }),
          expect.objectContaining({ name: 'Mira v/o Pixel', attendance: 'PRESENT' }),
        ],
      }),
    );
  });

  it('lists where there is a place left, only on the days the Hof is short', async () => {
    mockListAvpHoefe.mockResolvedValue([USTER]);
    mockShifts.mockResolvedValue([
      { id: 'late', title: 'Bar', day: '2027-07-28', time: '20:00 - 23:00', takesEnrolments: true },
      {
        id: 'early',
        title: 'Zmorge',
        day: '2027-07-28',
        time: '06:00 - 08:00',
        places: 6,
        takesEnrolments: true,
      },
      {
        id: 'full',
        title: 'Abwasch',
        day: '2027-07-28',
        time: '13:00 - 15:00',
        places: 4,
        takesEnrolments: true,
      },
      {
        id: 'closed',
        title: 'Aufbau',
        day: '2027-07-28',
        time: '09:00 - 11:00',
        places: 4,
        takesEnrolments: false,
      },
      {
        id: 'abwasch',
        title: 'Abwasch',
        day: '2027-07-26',
        time: '18:30 - 21:00',
        places: 6,
        takesEnrolments: true,
      },
    ]);
    mockQuotas.mockResolvedValue(
      new Map([
        [
          'uster',
          new Map([
            ['2027-07-26', 1],
            ['2027-07-28', 2],
          ]),
        ],
      ]),
    );
    mockCounts.mockResolvedValue(
      new Map([
        ['early', 5],
        ['full', 4],
      ]),
    );

    const overview = await getHofShiftOverview(avp);

    expect(overview.days.map(({ day, openShifts }) => ({ day, openShifts }))).toEqual([
      { day: '2027-07-26', openShifts: [] },
      {
        day: '2027-07-28',
        openShifts: [
          { id: 'early', title: 'Zmorge', time: '06:00 - 08:00', placesLeft: 1 },
          // a shift without a maximum takes any number, so it names none
          { id: 'late', title: 'Bar', time: '20:00 - 23:00' },
        ],
      },
    ]);
  });

  it('names the Leitende without a shift; an enrolment of a deleted shift is none', async () => {
    mockListAvpHoefe.mockResolvedValue([USTER]);
    mockLeaders.mockResolvedValue([{ ceviDatabaseId: '4711', name: 'Alma Muster v/o Spatz' }]);

    const overview = await getHofShiftOverview(avp);

    expect(overview.leadersWithoutShift).toEqual([{ id: '4711', name: 'Alma Muster v/o Spatz' }]);
    expect(mockLeaders).toHaveBeenCalledWith('uster', [
      'Mira v/o Pixel',
      'Lucas v/o Fuchs',
      'Jolien',
    ]);
  });
});
