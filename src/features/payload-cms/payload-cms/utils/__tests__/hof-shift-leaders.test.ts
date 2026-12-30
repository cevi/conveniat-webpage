jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));

import { listLeadersWithoutShift } from '@/features/payload-cms/payload-cms/utils/hof-shift-quotas';
import type { Payload } from 'payload';

const registration = (
  userId: string,
  firstName: string,
  roleType: string,
  nickname?: string,
): Record<string, unknown> => ({
  eventId: '991005',
  userId,
  firstName,
  lastName: 'Muster',
  nickname,
  fullName: `${firstName} Muster`,
  roleType,
});

const documentsOf: Record<string, unknown[]> = {
  hoefe: [{ id: 'uster', events: [{ eventId: '991005' }] }],
  users: [{ id: 'user-1', cevi_db_uuid: 1 }],
  'bill-participants': [
    registration('1', 'Anna', 'Event::Role::AssistantLeader', 'Fuchs'),
    registration('2', 'Timo', 'Event::Role::AssistantLeader', 'Luchs'),
    // registered twice, listed once
    registration('2', 'Timo', 'Event::Role::Cook', 'Luchs'),
    registration('3', 'Alma', 'Event::Role::Leader'),
    registration('4', 'Kim', 'Event::Role::Participant'),
  ],
};

const payload = {
  find: jest.fn(({ collection }: { collection: string }) =>
    Promise.resolve({ docs: documentsOf[collection] ?? [] }),
  ),
} as unknown as Pick<Payload, 'find'>;

it('lists the Leitende of the Hof who took no shift, and no Teilnehmende', async () => {
  await expect(listLeadersWithoutShift(payload, 'uster', ['user-1'])).resolves.toEqual([
    { ceviDatabaseId: '3', name: 'Alma Muster' },
    { ceviDatabaseId: '2', name: 'Timo Muster v/o Luchs' },
  ]);
});
