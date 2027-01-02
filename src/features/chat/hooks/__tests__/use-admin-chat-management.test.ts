/**
 * @jest-environment jsdom
 */
import { useAdminChatManagement } from '@/features/chat/hooks/use-admin-chat-management';
import { createTestTrpc, type TestTrpc } from '@/trpc/test-trpc';
import { act, renderHook } from '@testing-library/react';

jest.mock('@/features/chat/hooks/use-admin-realtime-connection', () => ({
  useAdminRealtimeConnection: (): unknown => ({ status: 'open', reconnect: jest.fn() }),
}));
jest.mock('superjson', () => ({ __esModule: true, default: {} }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const ALERT_ID = '0190a5b2-0000-7000-8000-000000000002';

/** The ids the sends carried, in order. */
const sentIds = (trpc: TestTrpc): unknown[] =>
  trpc.calls
    .filter(({ path }) => path === 'admin.postAdminMessage')
    .map(({ input }) => (input as { uuid: string }).uuid);

/** The first answer gets lost on its way back, the others arrive. */
const setUp = (): { trpc: TestTrpc; send: (text: string) => Promise<void> } => {
  let answers = 0;
  const trpc = createTestTrpc({
    'admin.listAlertChats': () => [],
    'admin.getChatMessages': () => ({ messages: [], currentUserId: 'dora' }),
    'admin.postAdminMessage': (input) => {
      answers += 1;
      if (answers === 1) throw new Error('response lost');
      return { uuid: (input as { uuid: string }).uuid, createdAt: new Date(), senderId: 'dora' };
    },
  });
  const { result } = renderHook(
    () =>
      useAdminChatManagement({
        canHandle: true,
        selectedChatId: ALERT_ID,
        showClosed: false,
        debouncedSearch: '',
        locale: 'de',
      }),
    { wrapper: trpc.wrapper },
  );
  return {
    trpc,
    send: (text) => act(async () => result.current.sendMessage(text).catch(() => {})),
  };
};

describe('sending an answer to an alert again', () => {
  it('keeps the id of the one that failed, so it is not stored twice', async () => {
    const { trpc, send } = setUp();
    await send('Wir kommen');
    await send('Wir kommen');

    const [first, second] = sentIds(trpc);
    expect(second).toBe(first);
  });

  it('takes a new id for another text, and for the same text once it arrived', async () => {
    const { trpc, send } = setUp();
    await send('Wir kommen');
    await send('Wo seid ihr?');
    await send('Ja');
    await send('Ja');

    expect(new Set(sentIds(trpc)).size).toBe(4);
  });
});
