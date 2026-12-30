jest.mock('@/features/payload-cms/payload-cms/endpoints/course-access', () => ({
  courseCollectionOf: (url: string): string =>
    url.includes('camp-schedule-entry') ? 'camp-schedule-entry' : 'helper-shifts',
}));
jest.mock('@/features/schedule/api/notify-moved-entry', () => ({
  previewEntryMove: jest.fn(() => Promise.resolve()),
  notifyMovedEntry: jest.fn().mockResolvedValue(37),
}));

import { entryMoveEndpoints } from '@/features/payload-cms/payload-cms/endpoints/entry-move';
import { notifyMovedEntry, previewEntryMove } from '@/features/schedule/api/notify-moved-entry';
import type { PayloadRequest } from 'payload';

const call = async (
  method: 'get' | 'post',
  mayUpdate: { blocks: boolean; shifts: boolean },
  path = 'camp-schedule-entry/e1/move?date=2027-07-24&time=15:00 - 16:00',
): Promise<Response> => {
  const url = new URL(`http://localhost/api/${path}`);
  const endpoint = entryMoveEndpoints.find((candidate) => candidate.method === method);
  if (endpoint === undefined) throw new Error(`no ${method} endpoint`);
  const collectionWith = (allowed: boolean): unknown => ({
    config: { access: { update: () => Promise.resolve(allowed) } },
  });
  return endpoint.handler({
    url: url.href,
    searchParams: url.searchParams,
    routeParams: { id: 'e1' },
    user: { id: 'u1' },
    payload: {
      collections: {
        'camp-schedule-entry': collectionWith(mayUpdate.blocks),
        'helper-shifts': collectionWith(mayUpdate.shifts),
      },
    },
  } as unknown as PayloadRequest);
};

beforeEach(() => jest.clearAllMocks());

describe('the move endpoints', () => {
  it('neither counts nor sends for somebody who may only edit the other collection', async () => {
    const onlyShifts = { blocks: false, shifts: true };
    await expect(call('get', onlyShifts)).resolves.toMatchObject({ status: 401 });
    await expect(call('post', onlyShifts)).resolves.toMatchObject({ status: 401 });
    expect(previewEntryMove).not.toHaveBeenCalled();
    expect(notifyMovedEntry).not.toHaveBeenCalled();
  });

  it('counting sends nothing', async () => {
    const response = await call('get', { blocks: true, shifts: false });
    await expect(response.json()).resolves.toEqual({});
    expect(notifyMovedEntry).not.toHaveBeenCalled();
  });

  it('sending answers with how many people get the push', async () => {
    const response = await call('post', { blocks: false, shifts: true }, 'helper-shifts/e1/move');
    await expect(response.json()).resolves.toEqual({ notified: 37 });
    expect(notifyMovedEntry).toHaveBeenCalledWith({ id: 'e1', type: 'SHIFT' });
  });
});
