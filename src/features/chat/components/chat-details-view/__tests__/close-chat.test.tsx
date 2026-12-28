/**
 * @jest-environment jsdom
 */

import type { ChatDetails } from '@/features/chat/api/types';
import { CloseChat } from '@/features/chat/components/chat-details-view/close-chat';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const CHAT_ID = 'chat-1';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/features/chat/context/chat-id-context', () => ({ useChatId: (): string => CHAT_ID }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

/** the details of a group of three, in which the signed-in user has `chatPermission` */
const renderCloseChat = (
  chatPermission: string,
  details: { type?: string; archivedAt?: Date | null } = {},
): TestTrpc => {
  const testTrpc = createTestTrpc({ 'chat.archiveChat': () => new Promise(() => {}) });
  const { trpc, queryClient, wrapper } = testTrpc;
  queryClient.setQueryData(trpc.chat.user.queryKey({}), 'user-me');
  queryClient.setQueryData(trpc.chat.chatDetails.queryKey({ chatId: CHAT_ID }), {
    id: CHAT_ID,
    name: 'Hofleitung $& Züri 11',
    type: 'GROUP',
    status: 'OPEN',
    archivedAt: null,
    participants: [
      { id: 'user-me', chatPermission },
      { id: 'user-anna', chatPermission: 'OWNER' },
      { id: 'user-ben', chatPermission: 'MEMBER' },
    ],
    ...details,
  } as ChatDetails);
  render(<CloseChat />, { wrapper });
  return testTrpc;
};

const closeRow = (): HTMLElement | null =>
  screen.queryByRole('button', { name: /^Chat für alle schliessen/ });

describe('CloseChat', () => {
  it.each([
    ['the owner', 'OWNER', {}, true],
    ['an admin', 'ADMIN', {}, true],
    ['a member', 'MEMBER', {}, false],
    ['the owner of a chat that is closed already', 'OWNER', { archivedAt: new Date() }, false],
    ['an admin of a course chat', 'ADMIN', { type: 'COURSE_GROUP' }, false],
    ['either side of a private chat', 'OWNER', { type: 'ONE_TO_ONE' }, false],
  ])('decides for %s whether to offer it', (_, permission, details, isOffered) => {
    renderCloseChat(permission, details);
    expect(closeRow() !== null).toBe(isOffered);
  });

  it('closes the chat only after a question that names it and how many are in it', async () => {
    const { calls } = renderCloseChat('ADMIN');

    fireEvent.click(closeRow() as HTMLElement);
    expect(
      screen.getByRole('alertdialog', { name: '«Hofleitung $& Züri 11» für alle schliessen?' }),
    ).toHaveAccessibleDescription(/für alle 3 Teilnehmenden lesbar/);
    expect(calls).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Für alle schliessen' }));
    await waitFor(() =>
      expect(calls).toEqual([{ path: 'chat.archiveChat', input: { chatUuid: CHAT_ID } }]),
    );
  });

  it('closes nothing when the question is cancelled', () => {
    const { calls } = renderCloseChat('OWNER');
    fireEvent.click(closeRow() as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls).toEqual([]);
  });
});
