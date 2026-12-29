jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));

import { HOF_ADMINISTRATOR_ROLE_CLASS } from '@/features/payload-cms/payload-cms/access-rules/hof-administrator-role';
import type { PeopleSelection } from '@/features/payload-cms/payload-cms/chat-channels/people-selection';
import { findSelectedUserIds } from '@/features/payload-cms/payload-cms/chat-channels/people-selection';
import type { Payload } from 'payload';

interface StoredHof {
  id: string;
  groupId: string;
  quartier?: string;
}

const uster: StoredHof = { id: 'uster', groupId: '4101', quartier: 'q3' };
const zueri11: StoredHof = { id: 'zueri11', groupId: '4102', quartier: 'q3' };
const thalwil: StoredHof = { id: 'thalwil', groupId: '4103', quartier: 'q2' };
const staefa: StoredHof = { id: 'staefa', groupId: '4104' };
const RESSORT = 77;

const users = [
  { id: 'at-uster', hoefe: ['uster'] },
  { id: 'at-uster-and-zueri11', hoefe: ['uster', 'zueri11'] },
  { id: 'at-thalwil', hoefe: ['thalwil'] },
  { id: 'at-staefa', hoefe: ['staefa'] },
  {
    id: 'avp-of-zueri11-not-registered',
    groups: [{ id: 4102, role_class: HOF_ADMINISTRATOR_ROLE_CLASS }],
  },
  { id: 'plain-member-of-the-hof-group', groups: [{ id: 4102, role_class: 'Mitglied' }] },
  { id: 'in-the-ressort', groups: [{ id: RESSORT }] },
  { id: 'without-anything' },
];

/** Answers the two finds of the selection, the Höfe by the `or` of ids and Quartiere. */
const payloadWith = (hoefe: StoredHof[]): Payload =>
  ({
    find: jest.fn(
      ({
        collection,
        where,
      }: {
        collection: string;
        where?: { or: [{ id: { in: string[] } }, { quartier: { in: string[] } }] };
      }) => {
        if (collection === 'users') return Promise.resolve({ docs: users });
        const [byId, byQuartier] = where?.or ?? [{ id: { in: [] } }, { quartier: { in: [] } }];
        return Promise.resolve({
          docs: hoefe.filter(
            (hof) =>
              byId.id.in.includes(hof.id) || byQuartier.quartier.in.includes(hof.quartier ?? ''),
          ),
        });
      },
    ),
  }) as unknown as Payload;

const select = async (
  selection: Partial<PeopleSelection>,
  hoefe = [uster, zueri11, thalwil, staefa],
): Promise<string[]> => [
  ...(await findSelectedUserIds(payloadWith(hoefe), {
    quartierIds: [],
    hofIds: [],
    ceviGroupIds: [],
    ...selection,
  })),
];

describe('findSelectedUserIds', () => {
  it('reaches everyone at the Höfe of a Quartier and their AVPs, each once', async () => {
    expect(await select({ quartierIds: ['q3'] })).toEqual([
      'at-uster',
      'at-uster-and-zueri11',
      'avp-of-zueri11-not-registered',
    ]);
  });

  it('reaches a single Hof, also one without a Quartier', async () => {
    expect(await select({ hofIds: ['staefa'] })).toEqual(['at-staefa']);
  });

  it('adds Quartiere, Höfe and groups together', async () => {
    expect(
      await select({ quartierIds: ['q2'], hofIds: ['uster'], ceviGroupIds: [RESSORT] }),
    ).toEqual(['at-uster', 'at-uster-and-zueri11', 'at-thalwil', 'in-the-ressort']);
  });

  it('follows a Hof that moved to another Quartier', async () => {
    const moved = [{ ...uster, quartier: 'q2' }, zueri11, thalwil, staefa];
    expect(await select({ quartierIds: ['q2'] }, moved)).toEqual([
      'at-uster',
      'at-uster-and-zueri11',
      'at-thalwil',
    ]);
  });

  it('reaches nobody through a Hof that was deleted', async () => {
    expect(await select({ hofIds: ['uster'] }, [zueri11, thalwil, staefa])).toEqual([]);
  });

  it('reaches nobody when nothing is picked', async () => {
    expect(await select({})).toEqual([]);
  });
});
