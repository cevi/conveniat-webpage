import { checkCapability } from '@/lib/capabilities';
import type { CapabilityChat } from '@/lib/capabilities/types';
import { CapabilityAction, CapabilitySubject } from '@/lib/capabilities/types';
import { ChatCapability, ChatStatus, ChatType } from '@/lib/prisma/enums';

import type { PrismaClientOrTransaction } from '@/types/types';

let mockMessagingEnabled = true;
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: (): Promise<boolean> => Promise.resolve(mockMessagingEnabled),
}));

const CHAT_ID = 'chat-1';

const openChat = (capabilities: ChatCapability[]): CapabilityChat => ({
  type: ChatType.GROUP,
  capabilities,
  status: ChatStatus.OPEN,
  archivedAt: null,
});

/** A client whose only table is the chat, counting how often it is read. */
const clientWith = (
  chat?: CapabilityChat,
): { prisma: PrismaClientOrTransaction; reads: () => number } => {
  const findUnique = jest.fn((): Promise<CapabilityChat | null> => Promise.resolve(chat ?? null));
  return {
    prisma: { chat: { findUnique } } as unknown as PrismaClientOrTransaction,
    reads: (): number => findUnique.mock.calls.length,
  };
};

/** Whether `chat` takes messages, for a caller that did not load it. */
const canSend = (chat: CapabilityChat): Promise<boolean> =>
  checkCapability(
    clientWith(chat).prisma,
    CapabilityAction.Send,
    CapabilitySubject.Messages,
    CHAT_ID,
  );

describe('chat capabilities', () => {
  beforeEach(() => {
    mockMessagingEnabled = true;
  });

  test('with messaging off, only the open chat of an emergency takes messages', async () => {
    mockMessagingEnabled = false;
    const group = openChat([ChatCapability.CAN_SEND_MESSAGES]);
    const emergency = { ...group, type: ChatType.EMERGENCY };
    await expect(canSend(group)).resolves.toBe(false);
    await expect(canSend(emergency)).resolves.toBe(true);
    await expect(canSend({ ...emergency, status: ChatStatus.CLOSED })).resolves.toBe(false);
  });

  test('a check given the chat decides on it without reading it again', async () => {
    const chat = openChat([ChatCapability.CAN_SEND_MESSAGES, ChatCapability.PICTURE_UPLOAD]);
    const { prisma, reads } = clientWith(chat);

    await expect(
      checkCapability(prisma, CapabilityAction.Send, CapabilitySubject.Messages, CHAT_ID, chat),
    ).resolves.toBe(true);
    await expect(
      checkCapability(prisma, CapabilityAction.Upload, CapabilitySubject.Images, CHAT_ID, chat),
    ).resolves.toBe(true);
    await expect(
      checkCapability(prisma, CapabilityAction.Create, CapabilitySubject.Threads, CHAT_ID, chat),
    ).resolves.toBe(false);
    expect(reads()).toBe(0);
  });

  test('a check without the chat reads it', async () => {
    const { prisma, reads } = clientWith(openChat([ChatCapability.PICTURE_UPLOAD]));

    await expect(
      checkCapability(prisma, CapabilityAction.Upload, CapabilitySubject.Images, CHAT_ID),
    ).resolves.toBe(true);
    expect(reads()).toBe(1);
  });

  test('a chat the caller found missing is not read again', async () => {
    const { prisma, reads } = clientWith(openChat([ChatCapability.PICTURE_UPLOAD]));

    await expect(
      checkCapability(prisma, CapabilityAction.Upload, CapabilitySubject.Images, CHAT_ID, null),
    ).resolves.toBe(false);
    expect(reads()).toBe(0);
  });

  test('a handed-in closed or archived chat is refused like a read one', async () => {
    const { prisma } = clientWith();
    const closed = { ...openChat([ChatCapability.CAN_SEND_MESSAGES]), status: ChatStatus.CLOSED };
    const archived = {
      ...openChat([ChatCapability.CAN_SEND_MESSAGES]),
      archivedAt: new Date(0),
    };

    for (const chat of [closed, archived] as CapabilityChat[]) {
      await expect(
        checkCapability(prisma, CapabilityAction.Send, CapabilitySubject.Messages, CHAT_ID, chat),
      ).resolves.toBe(false);
    }
  });
});
