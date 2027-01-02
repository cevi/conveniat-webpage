/**
 * @jest-environment jsdom
 */
const getTranslation = jest.fn();
jest.mock('@/trpc/client', () => ({
  SLOW_QUERY_CONTEXT: {},
  useTRPC: (): unknown => ({
    chat: {
      getMessageTranslation: {
        queryOptions: (input: unknown, options: object): object => ({
          queryKey: ['translation', input],
          queryFn: (): unknown => getTranslation(input),
          retry: false,
          ...options,
        }),
      },
    },
  }),
}));

import type { ChatMessage } from '@/features/chat/api/types';
import { useMessageTranslation } from '@/features/chat/hooks/use-message-translation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type React from 'react';

const message = {
  id: 'm1',
  type: 'TEXT_MSG',
  senderId: 'lea',
  createdAt: new Date(2027, 6, 26),
  messagePayload: { text: 'Un enfant est tombé.' },
} as unknown as ChatMessage;

const scope = {
  isCurrentUser: false,
  chatType: 'GROUP',
  capabilities: ['LIVE_TRANSLATION'] as string[] | undefined,
  locale: 'de' as const,
};

const render = (
  first: ChatMessage,
  given = scope,
  client = new QueryClient(),
): ReturnType<typeof renderHook<string | undefined, { shown: ChatMessage }>> => {
  return renderHook(({ shown }) => useMessageTranslation(shown, given), {
    initialProps: { shown: first },
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

beforeEach(() => {
  getTranslation.mockReset().mockResolvedValue({ text: 'Ein Kind ist gestürzt.' });
});

describe('useMessageTranslation', () => {
  it('reads the translation, and another one once the message is edited', async () => {
    const { result, rerender } = render(message);
    await waitFor(() => expect(result.current).toBe('Ein Kind ist gestürzt.'));

    getTranslation.mockResolvedValue({ text: 'Zwei Kinder sind gestürzt.' });
    rerender({ shown: { ...message, editedAt: new Date(2027, 6, 27) } });
    await waitFor(() => expect(result.current).toBe('Zwei Kinder sind gestürzt.'));
  });

  it('asks for an alert whose details the reader cannot load', async () => {
    const { result } = render(message, {
      ...scope,
      chatType: 'EMERGENCY',
      capabilities: undefined,
    });
    await waitFor(() => expect(result.current).toBe('Ein Kind ist gestürzt.'));
  });

  it('asks again the next time when the translation was off, and not for one it has', async () => {
    const client = new QueryClient();
    const open = (): ReturnType<typeof render> => render(message, scope, client);

    getTranslation.mockResolvedValue({ isOff: true });
    const first = open();
    await waitFor(() => expect(client.isFetching()).toBe(0));
    first.unmount();

    getTranslation.mockResolvedValue({ text: 'Ein Kind ist gestürzt.' });
    const second = open();
    await waitFor(() => expect(second.result.current).toBe('Ein Kind ist gestürzt.'));
    second.unmount();

    expect(open().result.current).toBe('Ein Kind ist gestürzt.');
    expect(getTranslation).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['in a chat without translation', message, { ...scope, capabilities: [] }],
    ['while another chat loads', message, { ...scope, capabilities: undefined }],
    ['for an own message', message, { ...scope, isCurrentUser: true }],
    ['for an image', { ...message, type: 'IMAGE_MSG' }, scope],
  ])('asks for nothing %s', (_case, shown, given) => {
    const { result } = render(shown, given);
    expect(result.current).toBeUndefined();
    expect(getTranslation).not.toHaveBeenCalled();
  });
});
