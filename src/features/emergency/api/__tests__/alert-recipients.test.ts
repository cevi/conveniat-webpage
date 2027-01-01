import { findAlertRecipients } from '@/features/emergency/api/alert-recipients';
import type { Payload } from 'payload';

jest.mock('@/features/chat/api/utils/piket-service', () => ({
  getActivePiketMembers: (): unknown => Promise.resolve([{ id: 'lea', name: 'Lea' }]),
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  Roles: { EmergencyCenter: 'emergency-center' },
  getRoleGroupIds: (): number[] => [113],
}));
const mockBlocked = jest.fn<Promise<Set<string>>, []>();
jest.mock('@/lib/push/find-blocked-user-ids', () => ({
  findBlockedUserIds: (): unknown => mockBlocked(),
}));

const payload = {
  find: () => Promise.resolve({ docs: [{ id: 'ben', fullName: 'Ben Muster' }] }),
} as unknown as Payload;
const alert = async (): Promise<unknown> => {
  const { team, members } = await findAlertRecipients(payload, 'reporter', new Date());
  return [team, members.map(({ id }) => id)];
};

it('alerts the people on piket, also when nobody can say who is blocked', async () => {
  mockBlocked.mockResolvedValueOnce(new Set());
  await expect(alert()).resolves.toEqual(['piket', ['lea']]);

  mockBlocked.mockRejectedValueOnce(new Error('down'));
  await expect(alert()).resolves.toEqual(['piket', ['lea']]);
});

it('lets the Einsatzzentrale stand in when the only person on piket is blocked', async () => {
  mockBlocked.mockResolvedValueOnce(new Set(['lea']));
  await expect(alert()).resolves.toEqual(['emergency-center', ['ben']]);
});
