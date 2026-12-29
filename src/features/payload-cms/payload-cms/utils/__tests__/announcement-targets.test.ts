import { loadAnnouncementTargets } from '@/features/payload-cms/payload-cms/utils/announcement-targets';
import type { Payload } from 'payload';

const block = {
  id: 'block',
  title: 'Turnierformen',
  timeslot: { date: '2027-07-27T10:00:00.000Z', time: '14:15 - 15:45' },
  location: { id: 'place', title: 'Spielwiese Mitte' },
};
const shift = {
  id: 'shift',
  title: 'Bühne aufbauen',
  meetingPoint: 'Bühne, Seite Materialzelt',
  timeslot: { date: '2027-07-28T10:00:00.000Z', time: '09:00 - 12:00' },
  location: null,
};
const page = {
  id: 'page',
  internalPageName: 'intern-42',
  content: { pageTitle: 'Fiche météo' },
  seo: { urlSlug: 'meteo' },
};

const stored: Record<string, unknown[]> = {
  'camp-schedule-entry': [block],
  'helper-shifts': [shift],
  'generic-page': [page],
};
const payload = {
  find: ({ collection }: { collection: string }) =>
    Promise.resolve({ docs: stored[collection] ?? [] }),
} as unknown as Payload;

const load = (targets: unknown): ReturnType<typeof loadAnnouncementTargets> =>
  loadAnnouncementTargets(payload, targets, 'fr');

describe('loadAnnouncementTargets', () => {
  it('copies what a card says, in the order of the editor, populated or not', async () => {
    expect(
      await load([
        { relationTo: 'helper-shifts', value: 'shift' },
        { relationTo: 'generic-page', value: 'page' },
        { relationTo: 'camp-schedule-entry', value: block },
      ]),
    ).toEqual([
      {
        kind: 'shift',
        id: 'shift',
        title: 'Bühne aufbauen',
        date: '2027-07-28T10:00:00.000Z',
        time: '09:00 - 12:00',
        place: 'Bühne, Seite Materialzelt',
      },
      { kind: 'page', id: 'page', title: 'Fiche météo', path: '/fr/meteo' },
      {
        kind: 'block',
        id: 'block',
        title: 'Turnierformen',
        date: '2027-07-27T10:00:00.000Z',
        time: '14:15 - 15:45',
        place: 'Spielwiese Mitte',
        placeId: 'place',
      },
    ]);
  });

  it('leaves out a deleted target and keeps three at most', async () => {
    expect(await load([{ relationTo: 'camp-schedule-entry', value: 'deleted' }])).toEqual([]);
    const four = Array.from({ length: 4 }, () => ({ relationTo: 'helper-shifts', value: 'shift' }));
    expect(await load(four)).toHaveLength(3);
  });

  it.each([[undefined], [null], ['x'], [[null, 'x', { relationTo: 'users', value: 'a' }]]])(
    'reads no target from the draft value %j',
    async (value) => {
      expect(await load(value)).toEqual([]);
    },
  );
});
