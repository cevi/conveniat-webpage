jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({}));
jest.mock('@/features/schedule/api/send-schedule-reminders', () => ({
  COLLECTION_OF: { PROGRAM: 'camp-schedule-entry', SHIFT: 'helper-shifts' },
}));
jest.mock('@/features/schedule/api/notify-entry-change', () => ({
  previewEntryCancellation: jest.fn(() => Promise.resolve({ title: 'Ballspiele' })),
  notifyEntryChange: jest.fn().mockResolvedValue(4),
}));

import { entryCancellationEndpoints } from '@/features/payload-cms/payload-cms/endpoints/entry-cancellation';
import { notifyEntryChange } from '@/features/schedule/api/notify-entry-change';
import type { PayloadRequest } from 'payload';

let cancelledAt: string | null;
const update = jest.fn(({ data }: { data: { cancelledAt: string | null } }): Promise<unknown> => {
  ({ cancelledAt } = data);
  return Promise.resolve({ cancelledAt });
});

const call = async (
  method: 'get' | 'patch' | 'post',
  { mayUpdate = true, body }: { mayUpdate?: boolean; body?: unknown } = {},
): Promise<Response> => {
  const endpoint = entryCancellationEndpoints.find((candidate) => candidate.method === method);
  if (endpoint === undefined) throw new Error(`no ${method} endpoint`);
  const mayUpdateEntry = (): Promise<boolean> => Promise.resolve(mayUpdate);
  const collection = { config: { access: { update: mayUpdateEntry } } };
  return endpoint.handler({
    url: 'http://localhost/api/camp-schedule-entry/e1/cancellation',
    routeParams: { id: 'e1' },
    user: { id: 'u1' },
    json: () => Promise.resolve(body),
    payload: {
      collections: { 'camp-schedule-entry': collection },
      update,
      findByID: () => Promise.resolve({ cancelledAt }),
    },
  } as unknown as PayloadRequest);
};

beforeEach(() => {
  jest.clearAllMocks();
  cancelledAt = JSON.parse('null') as null;
});

describe('the cancellation endpoints', () => {
  it.each(['get', 'patch', 'post'] as const)(
    'refuses %s from somebody who may not edit the entry',
    async (method) => {
      const response = await call(method, { mayUpdate: false, body: { cancelled: true } });
      expect(response.status).toBe(401);
      expect(update).not.toHaveBeenCalled();
      expect(notifyEntryChange).not.toHaveBeenCalled();
    },
  );

  it('cancels and takes that back without telling anybody', async () => {
    const response = await call('patch', { body: { cancelled: true } });
    const cancelled = (await response.json()) as { cancelledAt: string };
    expect(Date.parse(cancelled.cancelledAt)).not.toBeNaN();

    const reinstated = await call('patch', { body: { cancelled: false } });
    await expect(reinstated.json()).resolves.toEqual({ cancelledAt: null });
    expect(notifyEntryChange).not.toHaveBeenCalled();
  });

  it('changes nothing on a request that does not say what to do', async () => {
    await expect(call('patch', { body: {} })).resolves.toMatchObject({ status: 400 });
    expect(update).not.toHaveBeenCalled();
  });

  it('tells people what is stored, whatever the page of the editor still shows', async () => {
    cancelledAt = '2027-07-24T09:00:00.000Z';
    const response = await call('post');
    await expect(response.json()).resolves.toEqual({ notified: 4 });
    expect(notifyEntryChange).toHaveBeenLastCalledWith({ id: 'e1', type: 'PROGRAM' }, 'cancelled');

    cancelledAt = JSON.parse('null') as null;
    await call('post');
    expect(notifyEntryChange).toHaveBeenLastCalledWith({ id: 'e1', type: 'PROGRAM' }, 'reinstated');
  });
});
