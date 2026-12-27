const mockFind = jest.fn();
const mockForms = jest.fn();

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({
  getPayload: (): Promise<unknown> => Promise.resolve({ find: mockFind }),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): Record<string, jest.Mock> => ({ warn: jest.fn() }),
}));
jest.mock('@/features/hof-dashboard/api/hof-dashboard-areas', () => ({
  getHofDashboardAreas: (): Promise<unknown[]> => Promise.resolve([]),
}));
jest.mock('@/features/hof-dashboard/api/hof-dashboard-data', () => ({
  findDashboardForms: (): unknown => mockForms(),
  dashboardTitleOf: ({ title }: { title: string }): string => title,
  fieldsOf: (): unknown[] => [],
  idOf: (value: string | null | undefined): string | undefined => value ?? undefined,
  namesOfUsers: (): Promise<Map<string, string>> => Promise.resolve(new Map<string, string>()),
  reviewLogOf: ({ hofReviewLog }: { hofReviewLog: unknown[] }): unknown[] => hofReviewLog,
}));

import { getAuditLog } from '@/features/hof-dashboard/api/audit-log';

const entry = (id: string, form: string, reviews: unknown = null): Record<string, unknown> => ({
  id,
  form,
  formTitle: form,
  hof: 'hof-nord',
  hofName: 'Hof Nord',
  action: 'withdrawn',
  createdAt: '2026-11-03T10:00:00.000Z',
  reviews,
});

const read = async (isReviewer: boolean): Promise<string[]> => {
  const { events } = await getAuditLog({
    hoefe: [{ id: 'hof-nord', name: 'Hof Nord' }],
    ofOneHof: true,
    isReviewer,
    locale: 'de',
    search: '',
    limit: 10,
  });
  return events.map(({ action, form, by }) => [action, form?.title, by].join(' '));
};

beforeEach(() => {
  mockForms.mockResolvedValue([{ id: 'form-plan', title: 'Hofplan' }]);
  mockFind.mockImplementation(({ collection }: { collection: string }) => {
    const entries =
      collection === 'hof-dashboard-log'
        ? [
            entry('a', 'form-plan', [{ at: '2026-11-02T10:00:00.000Z', by: 'Sara' }]),
            entry('b', 'form-intern'),
          ]
        : [];
    return Promise.resolve({ docs: entries, totalDocs: entries.length });
  });
});

describe('getAuditLog', () => {
  it('keeps the review of a submission that was taken back', async () => {
    await expect(read(true)).resolves.toContain('reviewed Hofplan Sara');
  });

  it("shows a Hof's own people nothing of a form that is not on their dashboard", async () => {
    await expect(read(true)).resolves.toContain('withdrawn form-intern ');
    await expect(read(false)).resolves.toEqual(['withdrawn Hofplan ', 'reviewed Hofplan Sara']);
  });
});
