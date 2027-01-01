jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({}));

import { entryConfirmationEndpoints } from '@/features/payload-cms/payload-cms/endpoints/entry-confirmation';
import type { PayloadRequest } from 'payload';

const timeslot = { date: '2027-07-27T12:00:00.000Z', time: '16:00 - 17:00' };
const confirmedValues = {
  date: '2027-07-27',
  time: '16:00 - 17:00',
  location: 'p1',
  quartiere: ['q3'],
};
const stored = { id: 'e1', timeslot, location: 'p1', quartiere: ['q3'], confirmedValues };

let blocks: unknown[] = [];
let refused: { id: string; message: string }[] = [];
const names: Record<string, unknown[]> = {
  'camp-map-annotations': [
    { id: 'p1', title: 'Lagerplatz' },
    { id: 'p2', title: 'Spielwiese' },
  ],
  quartiere: [{ id: 'q3', name: 'Phoenix' }],
};
const find = jest.fn(
  ({ collection, where }: { collection: string; where?: { id: { in: string[] } } }) => ({
    docs: (names[collection] ?? blocks).filter(
      (document_) => where?.id.in.includes((document_ as { id: string }).id) ?? true,
    ),
  }),
);
let contextOfUpdate: unknown;
const update = jest.fn(
  ({ where, req }: { where: { id: { in: string[] } }; req: PayloadRequest }) => {
    contextOfUpdate = { ...req.context };
    return {
      docs: where.id.in
        .filter((id) => !refused.some((error) => error.id === id))
        .map((id) => ({ id, title: 'Seilbrücke', confirmationStatus: 'confirmed' })),
      errors: refused,
    };
  },
);
const warn = jest.fn();

const call = async (
  path: string,
  { mayUpdate = true, body }: { mayUpdate?: boolean; body?: unknown } = {},
): Promise<Response> => {
  const endpoint = entryConfirmationEndpoints.find((candidate) => candidate.path === path);
  if (endpoint === undefined) throw new Error(`no endpoint ${path}`);
  const access = { update: (): Promise<boolean> => Promise.resolve(mayUpdate) };
  return endpoint.handler({
    url: 'http://localhost/api/camp-schedule-entry/e1',
    routeParams: { id: 'e1' },
    user: { id: 'u1' },
    context: {},
    json: () => Promise.resolve(body),
    payload: {
      collections: { 'camp-schedule-entry': { config: { access } } },
      find,
      findByID: () => Promise.resolve(stored),
      update,
      logger: { warn },
    },
  } as unknown as PayloadRequest);
};

beforeEach(() => {
  jest.clearAllMocks();
  blocks = [];
  refused = [];
});

describe('the confirmation endpoints', () => {
  it.each([
    ['/confirmation-overview', undefined],
    ['/:id/confirmation-changes', {}],
    ['/confirmation', { ids: ['e1'], confirmed: true }],
  ])('refuse %s to somebody who may not edit the blocks', async (path, body) => {
    const response = await call(path, { mayUpdate: false, body });
    expect(response.status).toBe(401);
    expect(find).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('count the provisional blocks of each day, in order and without the cancelled ones', async () => {
    const next = { date: '2027-07-28T12:00:00.000Z', time: '09:00 - 10:00' };
    blocks = [
      { timeslot: next, confirmationStatus: 'confirmed' },
      { timeslot, confirmationStatus: 'confirmed' },
      { timeslot, confirmationStatus: 'provisional' },
      // saved without a status, by a server that does not know it
      { timeslot },
      { timeslot, confirmationStatus: 'provisional', cancelledAt: '2027-05-12T08:00:00.000Z' },
    ];
    const response = await call('/confirmation-overview');
    await expect(response.json()).resolves.toEqual({
      days: [
        { date: '2027-07-27', total: 3, provisional: 2 },
        { date: '2027-07-28', total: 1, provisional: 0 },
      ],
    });
  });

  it('say what a save would change against the confirmation, with the names of the places', async () => {
    const response = await call('/:id/confirmation-changes', {
      body: { timeslot: { ...timeslot, time: '15:45 - 16:45' }, location: 'p2', quartiere: [] },
    });
    await expect(response.json()).resolves.toEqual({
      changes: [
        { field: 'time', from: '16:00 - 17:00', to: '15:45 - 16:45' },
        { field: 'location', from: 'Lagerplatz', to: 'Spielwiese' },
        { field: 'quartiere', from: 'Phoenix', to: '' },
      ],
    });
  });

  it('find no change in a form that holds the confirmed values', async () => {
    const response = await call('/:id/confirmation-changes', {
      body: { timeslot, location: 'p1', quartiere: ['q3'] },
    });
    await expect(response.json()).resolves.toEqual({ changes: [] });
  });

  it.each([true, false])('set the confirmation of the blocks to %s', async (confirmed) => {
    const response = await call('/confirmation', { body: { ids: ['e1', 'e2'], confirmed } });
    const { entries, failed } = (await response.json()) as { entries: unknown[]; failed: number };
    expect(entries).toHaveLength(2);
    expect(failed).toBe(0);
    expect(contextOfUpdate).toEqual({ entryConfirmation: confirmed });
  });

  it('confirm the others when one block cannot be saved, and say how many are left', async () => {
    refused = [{ id: 'e2', message: 'Ungültig: Beschreibung' }];
    const response = await call('/confirmation', { body: { ids: ['e1', 'e2'], confirmed: true } });
    await expect(response.json()).resolves.toMatchObject({ entries: [{ id: 'e1' }], failed: 1 });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([{}, { ids: [], confirmed: true }, { ids: ['e1'] }])(
    'change nothing on a request that does not say what to do: %j',
    async (body) => {
      const response = await call('/confirmation', { body });
      expect(response.status).toBe(400);
      expect(update).not.toHaveBeenCalled();
    },
  );
});
