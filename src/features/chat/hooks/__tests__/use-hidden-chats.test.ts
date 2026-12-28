/**
 * @jest-environment jsdom
 */

import { HIDDEN_CHATS_REFRESH_MS, useHiddenChats } from '@/features/chat/hooks/use-chats';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, renderHook } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

interface Setup extends Pick<TestTrpc, 'calls'> {
  show: (isVisible: boolean) => Promise<void>;
  /** the name of the one hidden chat, which counts the answers of the server */
  shownName: () => string | undefined;
}

/** enough for a request and its answer, and far less than the time between two refreshes */
const ANSWER_MS = 10;

/** Lets the time pass, and React show what came of it. */
const pass = (ms: number): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

const setup = async (): Promise<Setup> => {
  let answers = 0;
  const { calls, wrapper } = createTestTrpc({
    'chat.hiddenChats': (): object[] => {
      answers += 1;
      return [{ id: 'a', name: `answer ${answers}` }];
    },
  });
  const { result, rerender } = renderHook(
    ({ isVisible }: { isVisible: boolean }): ReturnType<typeof useHiddenChats> =>
      useHiddenChats(isVisible),
    { wrapper, initialProps: { isVisible: false } },
  );
  await pass(ANSWER_MS);
  return {
    calls,
    show: async (isVisible): Promise<void> => {
      rerender({ isVisible });
      await pass(ANSWER_MS);
    },
    shownName: () => result.current.data?.[0]?.name,
  };
};

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useHiddenChats', () => {
  it('fetches the chats again each time they are opened, however fresh they are', async () => {
    const { show, calls, shownName } = await setup();
    expect(shownName()).toBe('answer 1');

    await show(true);
    expect(calls).toHaveLength(2);
    expect(shownName()).toBe('answer 2');

    await show(false);
    expect(calls).toHaveLength(2);
    await show(true);
    expect(shownName()).toBe('answer 3');
  });

  it('does not poll while the chats are not open', async () => {
    const { calls } = await setup();

    await pass(HIDDEN_CHATS_REFRESH_MS * 3);

    expect(calls).toHaveLength(1);
  });

  it('keeps the open chats fresh, and stops once they are closed', async () => {
    const { show, calls, shownName } = await setup();
    await show(true);

    await pass(HIDDEN_CHATS_REFRESH_MS);
    await pass(ANSWER_MS);
    expect(calls).toHaveLength(3);
    expect(shownName()).toBe('answer 3');

    await show(false);
    await pass(HIDDEN_CHATS_REFRESH_MS * 3);
    expect(calls).toHaveLength(3);
  });
});
