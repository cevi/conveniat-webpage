/**
 * @jest-environment jsdom
 */
import { ChatNameSection } from '@/features/chat/components/chat-details-view/sections/chat-name-section';
import { useChatDetail } from '@/features/chat/hooks/use-chats';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const CHAT_ID = 'chat-avp-zueri-11';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

/** The section as the chat details show it, with the name from the cached chat. */
const Details: React.FC = () => (
  <ChatNameSection
    chatId={CHAT_ID}
    avatar={undefined}
    currentName={useChatDetail(CHAT_ID).data?.name ?? ''}
    meta=""
    canRename
    locale="de"
  />
);

const renderSection = (renameChat: ProcedureHandler): void => {
  const { trpc, queryClient, wrapper } = createTestTrpc({
    'chat.renameChat': renameChat,
    // the details with the new name never arrive, as on a slow network
    'chat.chatDetails': () => new Promise(() => {}),
  });
  queryClient.setQueryData(trpc.chat.chatDetails.queryKey({ chatId: CHAT_ID }), {
    id: CHAT_ID,
    name: 'AVP Züri 11',
  } as never);
  render(<Details />, { wrapper });
};

const input = (): HTMLInputElement => screen.getByRole('textbox', { name: 'Chat-Name' });

const saveAs = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Namen ändern' }));
  fireEvent.change(input(), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
};

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('renaming a group', () => {
  it('shows that it is saving, then the new name without waiting for the details', async () => {
    const answer = Promise.withResolvers<void>();
    renderSection(() => answer.promise);

    saveAs('AVP Cevi Uster');

    const saving = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Wird gespeichert …',
    });
    expect(saving.disabled).toBe(true);
    expect(input().value).toBe('AVP Cevi Uster');

    answer.resolve();
    expect(await screen.findByRole('heading', { name: 'AVP Cevi Uster' })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('keeps the typed name when the save fails, says so and saves it on the next try', async () => {
    const renameChat = jest.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderSection(renameChat);

    saveAs('AVP Cevi Uster');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Keine Verbindung. Versuche es erneut, sobald du wieder Empfang hast.',
    );
    expect(input().value).toBe('AVP Cevi Uster');

    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByRole('heading', { name: 'AVP Cevi Uster' })).toBeTruthy();
    expect(renameChat).toHaveBeenCalledTimes(2);
  });

  it('starts over without the old error after a cancel', async () => {
    renderSection(() => {
      throw testTrpcError('INTERNAL_SERVER_ERROR');
    });

    saveAs('AVP Cevi Uster');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Der Name konnte nicht gespeichert werden. Versuche es nochmals.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'AVP Züri 11' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Namen ändern' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input().value).toBe('AVP Züri 11');
  });
});
