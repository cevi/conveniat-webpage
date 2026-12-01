import type { Form } from '@/features/payload-cms/payload-types';

const PLAN = {
  id: 'form-plan',
  title: 'Hofbauten',
  hofDashboard: { area: 'infrastructure', entries: 'versions' },
} as unknown as Form;
const STAND = {
  id: 'form-stand',
  title: 'Stadtleben',
  hofDashboard: { area: 'program', entries: 'entries', titleField: 'name' },
} as unknown as Form;

interface Submission {
  id: string;
  form: string;
  hof: string;
  createdAt: string;
  approved?: boolean;
  hofReviewStatus?: string;
  submissionData?: { field: string; value: string }[];
}

/** Newest first, as the query sorts them. */
const SUBMISSIONS: Submission[] = [
  {
    id: 'stand-b',
    form: 'form-stand',
    hof: 'hof-nord',
    createdAt: '2026-11-20',
    submissionData: [{ field: 'name', value: ' Crêpestand ' }],
  },
  { id: 'plan-2', form: 'form-plan', hof: 'hof-nord', createdAt: '2026-11-10' },
  { id: 'plan-1', form: 'form-plan', hof: 'hof-nord', createdAt: '2026-11-01' },
  { id: 'stand-a', form: 'form-stand', hof: 'hof-nord', createdAt: '2026-10-01', approved: true },
  {
    id: 'stand-s',
    form: 'form-stand',
    hof: 'hof-sued',
    createdAt: '2026-09-01',
    hofReviewStatus: 'inReview',
  },
  {
    id: 'plan-s',
    form: 'form-plan',
    hof: 'hof-sued',
    createdAt: '2026-08-01',
    hofReviewStatus: 'revisionRequired',
  },
];

const mockFind = jest.fn(({ where }: { where: { id?: { in: string[] } } }) => {
  const ids = where.id?.in;
  const found = SUBMISSIONS.filter(({ id }) => ids === undefined || ids.includes(id));
  return Promise.resolve({ docs: found, totalDocs: found.length });
});
const mockForms = jest.fn(() => Promise.resolve([PLAN, STAND]));

jest.mock('@payload-config', () => ({ default: {} }), { virtual: true });
jest.mock('payload', () => ({
  getPayload: (): Promise<unknown> => Promise.resolve({ find: mockFind }),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): Record<string, jest.Mock> => ({ warn: jest.fn(), debug: jest.fn() }),
}));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/features/hof-dashboard/api/hof-dashboard-data', () => ({
  ...jest.requireActual<object>('@/features/hof-dashboard/api/hof-dashboard-data'),
  findDashboardForms: (): unknown => mockForms(),
}));

import { getReviewQueue } from '@/features/hof-dashboard/api/review-queue';

const HOEFE = [
  { id: 'hof-nord', name: 'Cevi Uster' },
  { id: 'hof-sued', name: 'Züri 11' },
];

describe('getReviewQueue', () => {
  it('lists what counts and waits by form, the longest waiting first', async () => {
    const queue = await getReviewQueue(HOEFE, 'de');
    expect(queue.map(({ id, items }) => [id, items.map((item) => item.id)])).toEqual([
      // accepted is done; in review still waits
      ['form-stand', ['stand-s', 'stand-b']],
      // only the newest version counts, and one sent back waits for the Hof
      ['form-plan', ['plan-2']],
    ]);
  });

  it('names an entry by the answer that names it, and no other by any', async () => {
    const queue = await getReviewQueue(HOEFE, 'de');
    expect(queue.flatMap(({ items }) => items.map(({ title }) => title))).toEqual([
      undefined,
      'Crêpestand',
      undefined,
    ]);
  });

  it('reads nothing without a Hof', async () => {
    mockFind.mockClear();
    await expect(getReviewQueue([], 'de')).resolves.toEqual([]);
    expect(mockFind).not.toHaveBeenCalled();
  });
});
