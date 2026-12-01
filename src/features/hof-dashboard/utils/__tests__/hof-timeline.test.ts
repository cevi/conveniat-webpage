import type {
  HofDashboardDeadline,
  HofDashboardForm,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import {
  groupByDeadline,
  timelineOf,
  type FormWithProgress,
} from '@/features/hof-dashboard/utils/hof-timeline';
import { getSubmissionProgress } from '@/features/hof-dashboard/utils/submission-progress';

const NOW = new Date('2026-11-30T12:00:00.000Z');

const form = (
  id: string,
  deadline?: string,
  {
    status,
    submittedAt = '2026-11-03T12:00:00.000Z',
    closed = false,
  }: {
    status?: 'submitted' | 'accepted' | 'revisionRequired';
    submittedAt?: string;
    closed?: boolean;
  } = {},
): FormWithProgress => ({
  form: {
    id,
    title: id,
    area: 'program',
    entries: status === undefined ? [] : [{ id: `${id}-1`, submittedAt, status }],
  } as unknown as HofDashboardForm,
  progress: getSubmissionProgress(
    { mode: 'versions', deadline, statuses: status === undefined ? [] : [status], closed },
    NOW,
  ),
});

const deadline = (date: string, title: string, area = 'program'): HofDashboardDeadline => ({
  id: title,
  date,
  title,
  area,
});

const JANUARY = '2027-01-31T12:00:00.000Z';

describe('groupByDeadline', () => {
  it('groups what is open by its day, whatever the time, and puts no deadline last', () => {
    const groups = groupByDeadline([
      form('undated'),
      form('late', JANUARY),
      form('same day', '2027-01-31T20:00:00.000Z'),
      form('overdue', '2026-11-28T12:00:00.000Z'),
      form('done', JANUARY, { status: 'submitted' }),
      form('closed', '2026-11-20T12:00:00.000Z', { closed: true }),
    ]);
    expect(groups.map(({ forms }) => forms.map(({ form: { id } }) => id))).toEqual([
      ['overdue'],
      ['late', 'same day'],
      ['undated'],
    ]);
  });
});

describe('timelineOf', () => {
  it('goes from what was handed in over today to what is due', () => {
    const days = timelineOf(
      [
        form('due', JANUARY),
        form('revise', JANUARY, { status: 'revisionRequired' }),
        // handed in long before it was due: on the day it was handed in
        form('done', JANUARY, { status: 'accepted' }),
        form('missed', '2026-11-20T12:00:00.000Z', { closed: true }),
        form('undated'),
      ],
      [],
      NOW,
    );
    expect(
      days.map(({ daysLeft, handedIn, due, closed }) => [
        daysLeft,
        ...[handedIn, due, closed].map((entries) => entries.map(({ form: { id } }) => id)),
      ]),
    ).toEqual([
      [-27, ['done'], [], []],
      [-10, [], [], ['missed']],
      [0, [], [], []],
      [62, [], ['due', 'revise'], []],
    ]);
  });

  it('adds the deadlines to come that no form of their area stands for', () => {
    const days = timelineOf(
      [form('due', JANUARY)],
      [
        deadline(JANUARY, 'repeats the form'),
        deadline(JANUARY, 'of another area', 'material'),
        deadline('2026-10-01T12:00:00.000Z', 'passed'),
        deadline('2027-07-21T12:00:00.000Z', 'Aufbaulager Höfe'),
      ],
      NOW,
    );
    expect(days.map(({ milestones }) => milestones.map(({ title }) => title))).toEqual([
      [],
      ['of another area'],
      ['Aufbaulager Höfe'],
    ]);
  });

  it('keeps a deadline to come whose form is handed in', () => {
    const days = timelineOf(
      [form('done', JANUARY, { status: 'submitted' })],
      [deadline(JANUARY, 'Grobkonzept')],
      NOW,
    );
    expect(days.flatMap(({ milestones }) => milestones.map(({ title }) => title))).toEqual([
      'Grobkonzept',
    ]);
  });

  it('counts the days in Zurich', () => {
    // half past midnight there, still the day before in UTC
    const [today] = timelineOf([form('due', '2026-11-30T23:30:00.000Z')], [], NOW).slice(-1);
    expect(today?.daysLeft).toBe(1);
  });
});
