jest.mock('payload', () => ({
  APIError: class APIError extends Error {
    public constructor(
      message: string,
      public readonly status: number,
      public readonly data: unknown,
      public readonly isPublic: boolean,
    ) {
      super(message);
    }
  },
}));
jest.mock('@/features/schedule/api/notify-entry-change', () => ({
  findAffectedUserIds: jest.fn(),
}));

import {
  refuseDeletingEntryWithPeople,
  refuseTrashingEntryWithPeople,
} from '@/features/payload-cms/payload-cms/hooks/refuse-deleting-entry-with-people';
import { findAffectedUserIds } from '@/features/schedule/api/notify-entry-change';

const AHEAD = { date: '2999-07-26T10:00:00.000Z', time: '14:00 - 15:00' };
const OVER = { date: '2020-07-26T10:00:00.000Z', time: '14:00 - 15:00' };
const NOW = '2027-01-01T10:00:00.000Z';

interface Entry {
  id: string;
  timeslot: typeof AHEAD;
  cancelledAt?: string;
  deletedAt?: string;
}

const block: Entry = { id: 'e1', timeslot: AHEAD };

const trash = (
  stored: Entry,
  {
    data = { deletedAt: NOW },
    slug = 'camp-schedule-entry',
    user = { id: 'u1' },
  }: { data?: object; slug?: string; user?: unknown } = {},
): Promise<unknown> =>
  Promise.resolve(
    refuseTrashingEntryWithPeople({
      data,
      originalDoc: stored,
      collection: { slug },
      req: { user, i18n: { language: 'de' } },
    } as never),
  );

const remove = (found: Entry | null): Promise<unknown> =>
  Promise.resolve(
    refuseDeletingEntryWithPeople({
      id: 'e1',
      collection: { slug: 'camp-schedule-entry' },
      req: {
        user: { id: 'u1' },
        i18n: { language: 'de' },
        payload: { findByID: () => Promise.resolve(found) },
      },
    } as never),
  );

beforeEach(() => {
  (findAffectedUserIds as jest.Mock).mockResolvedValue(['a', 'b']);
});

describe('deleting a block or a Schichteinsatz', () => {
  it('is refused while people count on it, and says how to go on', async () => {
    await expect(trash(block)).rejects.toMatchObject({
      status: 409,
      isPublic: true,
      message:
        '2 Personen sind eingeschrieben oder haben eine Erinnerung. Sage den Block zuerst ab.',
    });
    (findAffectedUserIds as jest.Mock).mockResolvedValue(['a']);
    await expect(trash(block, { slug: 'helper-shifts' })).rejects.toThrow(
      '1 Person ist eingeschrieben oder hat eine Erinnerung. Sage den Schichteinsatz zuerst ab.',
    );
  });

  it.each<[string, Entry]>([
    ['it was cancelled', { ...block, cancelledAt: NOW }],
    ['it is over', { ...block, timeslot: OVER }],
  ])('works when %s', async (_case, entry) => {
    await expect(trash(entry)).resolves.toEqual({ deletedAt: NOW });
  });

  it('works when nobody counts on it', async () => {
    (findAffectedUserIds as jest.Mock).mockResolvedValue([]);
    await expect(trash(block)).resolves.toEqual({ deletedAt: NOW });
  });

  it('leaves saving, restoring and scripts alone', async () => {
    await expect(trash(block, { data: { title: 'Neu' } })).resolves.toEqual({ title: 'Neu' });
    const inTrash = { ...block, deletedAt: NOW };
    await expect(trash(inTrash, { data: { deletedAt: null } })).resolves.toBeDefined();
    await expect(trash(block, { user: null })).resolves.toBeDefined();
  });

  it('is refused for good as well, unless it is in the trash already', async () => {
    await expect(remove(block)).rejects.toMatchObject({ status: 409 });
    await expect(remove(null)).resolves.toBeUndefined();
  });
});
