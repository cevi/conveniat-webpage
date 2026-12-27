import { renderRegionReportPdf } from '@/features/billing/services/render-region-report';
import {
  findRegionReport,
  toForecastAnswer,
  toSurveyAnswer,
} from '@/features/payload-cms/payload-cms/region-report/find-region-report';
import type {
  RegionReport,
  RegionReportInput,
  RegionRow,
} from '@/features/payload-cms/payload-cms/region-report/region-report';
import {
  buildRegionReport,
  hofTarget,
  openTimeBetween,
} from '@/features/payload-cms/payload-cms/region-report/region-report';
import { findHofByName } from '@/features/payload-cms/payload-cms/region-report/region-report-forecast';
import type { BillParticipant, FormSubmission } from '@/features/payload-cms/payload-types';
import type { Payload } from 'payload';

const NOW = new Date('2026-11-23T06:05:00Z');

const hof = (
  id: string,
  name: string,
  regions: RegionReportInput['hoefe'][number]['regions'] = [],
): RegionReportInput['hoefe'][number] => ({
  id,
  name,
  groupId: `group-${id}`,
  eventIds: [`event-${id}`],
  regions,
});

const HOEFE = [
  hof('uster', 'Uster'),
  hof('zueri10', 'Züri 10'),
  hof('zueri11', 'Züri 11'),
  hof('wil', 'Wil + Wängi'),
];

const forecast = (
  name: string,
  region: string,
  persons: number,
  submittedAt = '2025-09-01',
): RegionReportInput['forecast'][number] => ({
  name,
  region,
  persons,
  submittedAt: new Date(submittedAt),
  hofId: undefined,
});

const participant = (
  hofId: string,
  firstSyncDate: string,
  extra: Partial<BillParticipant> = {},
): BillParticipant =>
  ({ eventId: `event-${hofId}`, status: 'new', firstSyncDate, ...extra }) as BillParticipant;

const survey = (
  hofId: string,
  extra: Partial<RegionReportInput['survey'][number]> = {},
): RegionReportInput['survey'][number] => ({
  hofId,
  submittedAt: new Date('2026-11-21T10:00:00Z'),
  reported: 0,
  expected: undefined,
  progress: 'intern_angelaufen',
  parents: 'geplant',
  wishes: [],
  ...extra,
});

const build = (input: Partial<RegionReportInput>, now = NOW): RegionReport =>
  buildRegionReport({ participants: [], hoefe: HOEFE, forecast: [], survey: [], ...input }, now);

const region = (report: RegionReport, key: string): RegionRow => {
  const found = report.regions.find((row) => row.key === key);
  if (found === undefined) throw new Error(`no region ${key}`);
  return found;
};

describe('findHofByName', () => {
  it.each([
    ['Cevi Züri 11', 'zueri11'],
    ['Cevi Züri 10', 'zueri10'],
    ['CEVI Wängi ', 'wil'],
    ['Cevi Uster-Greifensee', 'uster'],
  ])('places %s', (name, expected) => {
    expect(findHofByName(name, HOEFE)?.id).toBe(expected);
  });

  it('does not place a name that only shares generic words', () => {
    expect(findHofByName('Cevi Jungschar Oberwil', HOEFE)).toBeUndefined();
  });
});

/** The weekly totals of a camp with this one participant. */
const weeklyTotals = (extra: Partial<BillParticipant>): number[] =>
  build({ participants: [participant('uster', '2026-11-01', extra)] }).points.map(
    (point) => point.total,
  );

describe('buildRegionReport', () => {
  it('measures the registrations of a region against the forecast of its Abteilungen', () => {
    const report = build({
      forecast: [
        forecast('Cevi Uster', 'region_zuerich', 40),
        forecast('Cevi Wil', 'region_ostschweiz', 18),
      ],
      participants: [participant('uster', '2026-11-20'), participant('uster', '2026-09-20')],
    });

    expect(region(report, 'region_zuerich')).toMatchObject({
      forecast: 40,
      registered: 2,
      growth: 1,
      active: 1,
      idle: 0,
    });
    expect(region(report, 'region_ostschweiz')).toMatchObject({
      registered: 0,
      idle: 1,
      idleAbteilungen: [{ name: 'Cevi Wil', persons: 18, hofId: 'wil' }],
    });
  });

  it('measures a Hof against its Standortbestimmung, and against the forecast without one', () => {
    const report = build({
      forecast: [
        forecast('Cevi Uster', 'region_zuerich', 30),
        forecast('Cevi Züri 11', 'region_zuerich', 25),
      ],
      survey: [survey('uster', { expected: 67 })],
    });
    const targets = Object.fromEntries(
      region(report, 'region_zuerich').hoefe.map((row) => [row.id, hofTarget(row)]),
    );

    expect(targets).toMatchObject({ uster: 67, zueri11: 25 });
  });

  it('counts a Hof with a survey answer as active, and a forecast of nobody as declined', () => {
    const report = build({
      forecast: [
        forecast('Cevi Uster', 'region_zuerich', 40),
        forecast('Cevi Beispiel', 'region_zuerich', 0),
      ],
      survey: [survey('uster')],
    });

    expect(region(report, 'region_zuerich')).toMatchObject({ active: 1, idle: 0, declined: 1 });
  });

  it('keeps the newest forecast of an Abteilung and ignores what came after the baseline', () => {
    const report = build({
      forecast: [
        forecast('Cevi Uster', 'region_zuerich', 20, '2025-08-01'),
        forecast('cevi uster ', 'region_zuerich', 40, '2025-10-01'),
        forecast('Cevi Uster', 'region_zuerich', 5, '2026-09-01'),
        forecast('Cevi Züri 11', 'region_zuerich', 30, '2026-09-01'),
      ],
      participants: [participant('zueri11', '2026-11-20')],
    });

    // the late answer still places its Hof in the region
    expect(region(report, 'region_zuerich')).toMatchObject({
      abteilungen: 1,
      forecast: 40,
      registered: 1,
    });
  });

  it('counts a cancelled registration until it was removed', () => {
    const report = build({
      participants: [
        participant('uster', '2026-11-01'),
        participant('uster', '2026-11-01', {
          status: 'removed',
          syncHistory: [{ date: '2026-11-18T02:00:00Z', action: 'removed_detected' }],
        }),
      ],
    });

    expect(report.points.map((point) => point.total)).toEqual([2, 2, 2, 1]);
    expect(report.newThisWeek).toBe(-1);
  });

  it('keeps the weeks somebody was away when they come back, also when they leave again', () => {
    const syncHistory = [
      { date: '2026-11-01T02:00:00Z', action: 'first_sync' },
      { date: '2026-11-05T02:00:00Z', action: 'removed_detected' },
      {
        date: '2026-11-12T02:00:00Z',
        action: 'participant_updated',
        diff: { status: { from: 'removed', to: 're_added' } },
      },
    ];

    // 2, 9, 16 and 23 November
    expect(weeklyTotals({ status: 're_added', syncHistory })).toEqual([1, 0, 1, 1]);
    expect(
      weeklyTotals({
        status: 'removed',
        syncHistory: [...syncHistory, { date: '2026-11-18T02:00:00Z', action: 'manually_removed' }],
      }),
    ).toEqual([1, 0, 1, 0]);
  });

  it('counts somebody registered whose history does not say when they came back', () => {
    expect(
      weeklyTotals({
        status: 'paid',
        syncHistory: [{ date: '2026-11-05T02:00:00Z', action: 'removed_detected' }],
      }),
    ).toEqual([1, 1, 1, 1]);
  });

  it('counts a Hof of two regions in both and once in the total', () => {
    const report = build({
      hoefe: [hof('shared', 'Horw + Herisau', ['ag_so_lu_zg', 'region_ostschweiz'])],
      forecast: [
        forecast('Cevi Horw', 'ag_so_lu_zg', 30),
        forecast('Cevi Herisau', 'region_ostschweiz', 50),
        forecast('Cevi Aarburg', 'ag_so_lu_zg', 10),
      ],
      participants: [participant('shared', '2026-11-20')],
    });

    expect(region(report, 'ag_so_lu_zg')).toMatchObject({ registered: 1, forecast: 90, idle: 1 });
    expect(region(report, 'region_ostschweiz')).toMatchObject({ registered: 1, forecast: 80 });
    expect(report.totals).toMatchObject({ registered: 1, forecast: 90, abteilungen: 3 });
  });

  it('lets the Cevi.DB group place a Hof, not its largest Abteilung', () => {
    const report = build({
      hoefe: [hof('pfaeffikon', 'Pfäffikon + Windisch', ['region_zuerich'])],
      forecast: [
        forecast('Cevi Pfäffikon', 'region_zuerich', 35),
        forecast('Cevi Windisch', 'ag_so_lu_zg', 40),
      ],
      participants: [participant('pfaeffikon', '2026-11-20')],
    });

    expect(region(report, 'region_zuerich')).toMatchObject({ registered: 1, forecast: 75 });
    expect(report.regions.map(({ key }) => key)).not.toContain('ag_so_lu_zg');
  });

  it('lists the Höfe of a region without any movement, and what is blocked', () => {
    const report = build({
      hoefe: [
        hof('uster', 'Uster', ['region_zuerich']),
        hof('zueri10', 'Züri 10', ['region_zuerich']),
      ],
      forecast: [forecast('Cevi Uster', 'region_zuerich', 40)],
      participants: [
        participant('uster', '2026-11-20', { status: 'pflichtangaben_missing' }),
        participant('uster', '2026-11-20'),
      ],
    });

    expect(region(report, 'region_zuerich')).toMatchObject({
      blocked: 1,
      newThisWeek: 2,
      hoefe: [
        { name: 'Uster', registered: 2, blocked: 1 },
        { name: 'Züri 10', registered: 0, surveyed: false },
      ],
    });
  });

  it('keeps registrations nobody could place in the total', () => {
    const report = build({
      forecast: [forecast('Cevi Uster', 'region_zuerich', 40)],
      participants: [participant('uster', '2026-11-20'), participant('gone', '2026-11-20')],
    });

    expect(report.total).toBe(2);
    expect(region(report, 'none').registered).toBe(1);
    expect(report.totals.registered).toBe(2);
  });

  it('reads only the newest survey answer of a Hof', () => {
    const report = build({
      survey: [
        survey('uster', {
          submittedAt: new Date('2026-11-22'),
          reported: 12,
          wishes: ['elternbrief'],
        }),
        survey('uster', {
          submittedAt: new Date('2026-11-20'),
          reported: 99,
          wishes: ['kontakt_ok'],
        }),
      ],
      participants: [participant('uster', '2026-11-20')],
    });

    expect(report.surveyedHoefe).toBe(1);
    expect(report.collectedNotEntered).toBe(11);
    expect([...report.wishes]).toEqual([['elternbrief', 1]]);
  });

  it('keeps the scenarios in order and lets the regions add up to the realistic one', () => {
    const report = build({
      forecast: [
        forecast('Cevi Uster', 'region_zuerich', 40),
        forecast('Cevi Wil', 'region_ostschweiz', 30),
      ],
      survey: [survey('uster', { expected: 20 })],
      participants: Array.from({ length: 12 }, () => participant('uster', '2026-11-20')),
    });

    const { outlook } = report;
    if (outlook === undefined) throw new Error('no outlook');
    expect(outlook.expectationShare).toBe(0.5);
    expect(outlook.realistic).toBeGreaterThanOrEqual(outlook.cautious);
    expect(outlook.optimistic).toBeGreaterThanOrEqual(outlook.realistic);
    expect(report.totals.expected).toBeCloseTo(outlook.realistic);
  });

  it('lets the regions add up to the realistic scenario beyond their forecast', () => {
    const report = build({
      forecast: [forecast('Cevi Uster', 'region_zuerich', 2)],
      participants: Array.from({ length: 6 }, () => participant('uster', '2026-11-20')),
    });

    const { outlook } = report;
    if (outlook === undefined) throw new Error('no outlook');
    expect(outlook.realistic).toBeGreaterThan(6);
    expect(report.totals.expected).toBeCloseTo(outlook.realistic);
  });

  it('never expects fewer than are registered, also of registrations without a Hof', () => {
    const report = build({
      forecast: [
        forecast('Cevi Uster', 'region_zuerich', 8),
        forecast('Cevi Wil', 'region_ostschweiz', 3),
      ],
      participants: [
        ...Array.from({ length: 6 }, () => participant('uster', '2026-11-20')),
        ...Array.from({ length: 4 }, () => participant('gone', '2026-11-20')),
      ],
    });

    for (const row of report.regions) {
      expect(row.expected).toBeGreaterThanOrEqual(row.registered);
    }
    expect(report.totals.expected).toBeCloseTo(report.outlook?.realistic ?? 0);
  });

  it('has no outlook once registration is closed', () => {
    expect(build({}, new Date('2027-02-01T06:00:00Z')).outlook).toBeUndefined();
  });

  it('lets the outlook stand still over the holidays', () => {
    expect(
      openTimeBetween(new Date('2026-12-20T00:00:00+01:00'), new Date('2027-01-05T00:00:00+01:00')),
    ).toBe(2 * 86_400_000);
  });
});

const submission = (answers: Record<string, string>, hofId?: string): FormSubmission =>
  ({
    createdAt: '2026-11-21T10:00:00Z',
    hof: hofId,
    submissionData: Object.entries(answers).map(([field, value]) => ({ field, value })),
  }) as FormSubmission;

describe('form answers', () => {
  it('reads the forecast of an Abteilung', () => {
    expect(
      toForecastAnswer(
        submission({
          local_group_name: 'Cevi Uster',
          region: 'region_zuerich',
          tn_count: '30',
          leader_count: '10',
        }),
      ),
    ).toMatchObject({ name: 'Cevi Uster', region: 'region_zuerich', persons: 40 });
  });

  it('does not count with a negative number', () => {
    expect(
      toSurveyAnswer(
        submission({ tn_insgesamt: '2', lt_insgesamt: '-16', tn_angemeldet: '3' }, 'uster'),
      ),
    ).toMatchObject({ expected: undefined, reported: 3 });
  });

  it('skips a survey answer without a Hof', () => {
    expect(toSurveyAnswer(submission({ tn_insgesamt: '2' }))).toBeUndefined();
  });
});

describe('findRegionReport', () => {
  it('counts neither an excluded Hof nor its registrations', async () => {
    const found: Record<string, unknown[]> = {
      'form-submissions': [
        submission({ local_group_name: 'Cevi Uster', region: 'region_zuerich', tn_count: '40' }),
      ],
      hoefe: [
        { id: 'uster', name: 'Uster', groupId: '1', events: [{ eventId: 'event-uster' }] },
        {
          id: 'zueri11',
          name: 'Züri 11',
          groupId: '2',
          events: [{ eventId: 'event-zueri11' }],
          excludedFromReport: true,
        },
      ],
    };
    const payload = {
      find: ({ collection }: { collection: string }) =>
        Promise.resolve({ docs: found[collection] ?? [] }),
    } as unknown as Payload;

    const report = await findRegionReport(
      payload,
      [
        participant('uster', '2026-11-20', { status: 'pflichtangaben_missing' }),
        participant('zueri11', '2026-11-20', { status: 'pflichtangaben_missing' }),
        // an event the Hof no longer runs
        participant('gone', '2026-11-20', { groupId: '2' }),
      ],
      NOW,
    );

    expect(report).toMatchObject({ total: 1, blocked: 1, hofCount: 1 });
    expect(report?.regions.map((row) => row.key)).toEqual(['region_zuerich']);
  });
});

describe('renderRegionReportPdf', () => {
  it.each([
    ['a full report', NOW],
    ['a report after the Anmeldeschluss', new Date('2027-02-08T06:05:00Z')],
  ])('renders %s', async (_name, now) => {
    const report = build(
      {
        forecast: [forecast('Cevi Uster', 'region_zuerich', 40), forecast('Cevi Wil', 'uc', 30)],
        participants: [participant('uster', '2026-11-01')],
        survey: [survey('uster', { wishes: ['elternbrief'] })],
      },
      now,
    );
    const pdf = await renderRegionReportPdf(report);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('renders a camp without a single registration', async () => {
    const pdf = await renderRegionReportPdf(build({}));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
