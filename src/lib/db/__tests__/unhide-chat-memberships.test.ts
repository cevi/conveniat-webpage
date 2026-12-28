const publish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => publish(...arguments_) },
}));

import {
  unhideAllMemberships,
  unhideMembershipForUser,
  unhideMembershipsOnNewMessage,
} from '@/lib/db/unhide-chat-memberships';
import { ChatType } from '@/lib/prisma/enums';
import type { PrismaClientOrTransaction } from '@/types/types';

interface Membership {
  userId: string;
  chatId: string;
  hasDeleted: boolean;
  mutedAt: Date | null;
}
type Where = Partial<Membership> & { OR?: Partial<Membership>[] };

let memberships: Membership[];

/** Answers plain equalities and an `OR` of them, as Prisma would. */
const matches = (membership: Membership, { OR, ...equalities }: Where): boolean =>
  Object.entries(equalities).every(
    ([key, value]) => membership[key as keyof Membership] === value,
  ) &&
  (OR === undefined || OR.some((where) => matches(membership, where)));

const prisma = {
  chatMembership: {
    updateManyAndReturn: ({
      where,
      data,
    }: {
      where: Where;
      data: Partial<Membership>;
    }): Promise<{ userId: string }[]> => {
      const updated = memberships.filter((membership) => matches(membership, where));
      for (const membership of updated) Object.assign(membership, data);
      return Promise.resolve(updated.map(({ userId }) => ({ userId })));
    },
  },
} as unknown as PrismaClientOrTransaction;

const CHAT = 'cevi-uster';
const row = (userId: string, hasDeleted: boolean, muted: boolean, chatId = CHAT): Membership => ({
  userId,
  chatId,
  hasDeleted,
  mutedAt: muted ? new Date(0) : null,
});

const stillHidden = (): string[] =>
  memberships.filter((m) => m.hasDeleted && m.chatId === CHAT).map((m) => m.userId);
/** Whose own channel heard that a chat is back. */
const announcedTo = (): unknown[] => publish.mock.calls.map(([channel]) => channel);

beforeEach(() => {
  publish.mockClear();
  memberships = [
    row('sender', true, true),
    row('visible', false, false),
    row('hidden', true, false),
    row('hidden-and-muted', true, true),
    row('hidden', true, false, 'another-chat'),
  ];
});

const newMessageIn = (chatType: ChatType): Promise<string[]> =>
  unhideMembershipsOnNewMessage({ prisma, chatId: CHAT, chatType, senderId: 'sender' });

describe('a new message in a hidden chat', () => {
  it.each([
    ChatType.ONE_TO_ONE,
    ChatType.GROUP,
    ChatType.COURSE_GROUP,
    ChatType.FORUM_CONVERSATION,
  ])('brings a %s chat back to its sender and to whoever did not mute it', async (chatType) => {
    await expect(newMessageIn(chatType)).resolves.toEqual(['sender', 'hidden']);

    expect(stillHidden()).toEqual(['hidden-and-muted']);
    expect(announcedTo()).toEqual(['sender', 'hidden']);
  });

  it.each([ChatType.EMERGENCY, ChatType.SUPPORT_GROUP])(
    'brings a %s chat back to everybody, muted or not',
    async (chatType) => {
      await newMessageIn(chatType);

      expect(stillHidden()).toEqual([]);
      expect(announcedTo()).toEqual(['sender', 'hidden', 'hidden-and-muted']);
    },
  );

  it('leaves another chat of the same person hidden', async () => {
    await newMessageIn(ChatType.GROUP);

    expect(memberships.at(-1)?.hasDeleted).toBe(true);
  });

  it('announces the return once the transaction has committed, not before', async () => {
    const callbacks: (() => void)[] = [];
    await unhideMembershipsOnNewMessage({
      prisma,
      chatId: CHAT,
      chatType: ChatType.GROUP,
      senderId: 'sender',
      afterCommit: (callback) => callbacks.push(callback),
    });
    expect(publish).not.toHaveBeenCalled();

    for (const callback of callbacks) callback();
    expect(publish).toHaveBeenCalledWith('hidden', {
      type: 'new_chat',
      chatId: CHAT,
      senderId: 'sender',
    });
  });
});

const bringBackTo = (userId: string): Promise<void> =>
  unhideMembershipForUser({ prisma, chatId: CHAT, userId, actorId: 'owner' });

describe('bringing a chat back to one person', () => {
  it('returns it to them even if they muted it, and to nobody else', async () => {
    await bringBackTo('hidden-and-muted');

    expect(stillHidden()).toEqual(['sender', 'hidden']);
    expect(publish.mock.calls).toEqual([
      ['hidden-and-muted', { type: 'new_chat', chatId: CHAT, senderId: 'owner' }],
    ]);
  });

  it('says nothing to somebody who never hid it', async () => {
    await bringBackTo('visible');

    expect(publish).not.toHaveBeenCalled();
  });
});

describe('reopening a chat', () => {
  it('brings it back to everybody who hid it', async () => {
    await unhideAllMemberships({ prisma, chatId: CHAT, actorId: 'system' });

    expect(stillHidden()).toEqual([]);
    expect(announcedTo()).toEqual(['sender', 'hidden', 'hidden-and-muted']);
  });
});
