import { assertWriteAbilities } from '@/features/chat/api/checks/assert-can-write-in-chat';
import type { CapabilityChat } from '@/lib/capabilities/types';
import { ChatCapability, ChatStatus, ChatType } from '@/lib/prisma/enums';

import type { PrismaClientOrTransaction } from '@/types/types';

jest.mock('@/utils/server-logger', () => ({
  createLogger: (): { warn: () => void } => ({ warn: jest.fn() }),
}));
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: (): Promise<boolean> => Promise.resolve(true),
}));

const CHAT_ID = 'chat-1';

const openChat = (capabilities: ChatCapability[]): CapabilityChat => ({
  type: ChatType.GROUP,
  capabilities,
  status: ChatStatus.OPEN,
  archivedAt: null,
});

describe('assertWriteAbilities', () => {
  test('a thread reply checks sending and threads on the chat it was given', async () => {
    const findUnique = jest.fn();
    const prisma = { chat: { findUnique } } as unknown as PrismaClientOrTransaction;

    await expect(
      assertWriteAbilities(
        prisma,
        CHAT_ID,
        'thread-1',
        openChat([ChatCapability.CAN_SEND_MESSAGES, ChatCapability.THREADS]),
      ),
    ).resolves.toBeUndefined();
    await expect(
      assertWriteAbilities(
        prisma,
        CHAT_ID,
        'thread-1',
        openChat([ChatCapability.CAN_SEND_MESSAGES]),
      ),
    ).rejects.toThrow('Threading is not enabled in this chat.');
    await expect(
      assertWriteAbilities(prisma, CHAT_ID, 'thread-1', openChat([ChatCapability.THREADS])),
    ).rejects.toMatchObject({ reason: 'messagingDisabled' });

    expect(findUnique).not.toHaveBeenCalled();
  });

  test('a caller that did not load the chat hears that it is closed as well', async () => {
    const chat = { ...openChat([ChatCapability.CAN_SEND_MESSAGES]), archivedAt: new Date(0) };
    const prisma = {
      chat: { findUnique: (): Promise<CapabilityChat> => Promise.resolve(chat) },
    } as unknown as PrismaClientOrTransaction;

    await expect(assertWriteAbilities(prisma, CHAT_ID)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      reason: 'chatArchived',
    });
  });
});
