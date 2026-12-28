jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { CEVIDB_GROUP_PROGRAM_TEAM: [] },
}));
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    user: { upsert: jest.fn() },
    chatMembership: { upsert: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
    forumPostAssignment: { findMany: jest.fn(() => Promise.resolve([])) },
    forumPost: { findMany: jest.fn(() => Promise.resolve([])) },
  },
}));
jest.mock('@/lib/db/publish-membership-revoked', () => ({
  publishMembershipRevoked: jest.fn(),
}));

import { setAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { HOF_ADMINISTRATOR_ROLE_CLASS } from '@/features/payload-cms/payload-cms/access-rules/hof-administrator-role';
import { syncNewUserAnnouncementChatsTask } from '@/features/payload-cms/payload-cms/tasks/sync-new-user-announcement-chats';
import prisma from '@/lib/db/prisma';
import { publishMembershipRevoked } from '@/lib/db/publish-membership-revoked';
import type { PayloadRequest } from 'payload';

const USTER = '4101';
const AVP_CHAT = 'chat-avps';
const EVERYONE_CHAT = 'chat-all';
const PROGRAM_CHAT = 'chat-program';
const PROGRAM_GROUP = 4800;

const memberships = jest.mocked(prisma.chatMembership);

/** Loads the rights given in the admin panel. */
const findGrants = jest.fn<Promise<{ docs: object[] }>, []>();

/** Runs the login sync for a user who now holds the given groups. */
const runFor = async (groups: object[]): Promise<void> => {
  const payload = {
    logger: { debug: jest.fn(), error: jest.fn() },
    findByID: jest.fn().mockResolvedValue({ id: 'user-1', fullName: 'Pia Muster', groups }),
    find: jest.fn(({ collection }: { collection: string }) => {
      if (collection === 'hoefe') {
        return Promise.resolve({ docs: [{ id: 'hof-uster', groupId: USTER }] });
      }
      if (collection === 'access-grants') return findGrants();
      // the forum topics are channels too; this user's case has none
      if (collection === 'forum-topics') return Promise.resolve({ docs: [] });
      return Promise.resolve({
        docs: [
          { targetType: 'avps', chatUuid: AVP_CHAT },
          { targetType: 'all', chatUuid: EVERYONE_CHAT },
          { targetType: 'roles', targetRoles: ['program-team'], chatUuid: PROGRAM_CHAT },
        ],
      });
    }),
  };
  const handler = syncNewUserAnnouncementChatsTask.handler as (args: {
    input: { userId: string };
    req: PayloadRequest;
  }) => Promise<unknown>;
  await handler({ input: { userId: 'user-1' }, req: { payload } as unknown as PayloadRequest });
};

describe('the announcement channel sync on login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAccessGrants([]);
    findGrants.mockResolvedValue({ docs: [] });
    memberships.findMany.mockResolvedValue([]);
  });

  it('adds an Adressverwalter of a Hof to the AVP channel', async () => {
    await runFor([{ id: Number(USTER), role_class: HOF_ADMINISTRATOR_ROLE_CLASS }]);

    const joined = memberships.upsert.mock.calls.map(([call]) => call.create.chatId);
    expect(joined).toEqual([AVP_CHAT, EVERYONE_CHAT]);
  });

  it('takes someone who lost the role out of the AVP channel, and tells their open streams', async () => {
    memberships.findMany.mockResolvedValue([{ chatId: AVP_CHAT }] as never);

    await runFor([
      { id: Number(USTER), role_class: 'Group::MitgliederorganisationExterne::Mitglied' },
    ]);

    const [removal] = memberships.deleteMany.mock.calls[0] ?? [];
    expect(removal?.where).toMatchObject({ userId: 'user-1', chatId: { in: [AVP_CHAT] } });
    expect(publishMembershipRevoked).toHaveBeenCalledWith('user-1', AVP_CHAT, 'user-1');
  });

  it('adds the people of a group that was given the role of a channel', async () => {
    findGrants.mockResolvedValue({
      docs: [{ groupId: PROGRAM_GROUP, target: 'role/program-team' }],
    });

    await runFor([{ id: PROGRAM_GROUP }]);

    const joined = memberships.upsert.mock.calls.map(([call]) => call.create.chatId);
    expect(joined).toEqual([EVERYONE_CHAT, PROGRAM_CHAT]);
  });

  it('takes them out once the role is gone, also with the old rights still in memory', async () => {
    setAccessGrants([{ kind: 'role', groupId: PROGRAM_GROUP, role: 'program-team' }]);
    memberships.findMany.mockResolvedValue([{ chatId: PROGRAM_CHAT }] as never);

    await runFor([{ id: PROGRAM_GROUP }]);

    const [removal] = memberships.deleteMany.mock.calls[0] ?? [];
    expect(removal?.where).toMatchObject({ userId: 'user-1', chatId: { in: [PROGRAM_CHAT] } });
  });

  it('takes nobody out while the rights cannot be loaded', async () => {
    findGrants.mockRejectedValue(new Error('database is gone'));
    memberships.findMany.mockResolvedValue([{ chatId: PROGRAM_CHAT }] as never);

    await expect(runFor([{ id: PROGRAM_GROUP }])).rejects.toThrow('could not be loaded');
    expect(memberships.deleteMany.mock.calls).toEqual([]);
  });
});
