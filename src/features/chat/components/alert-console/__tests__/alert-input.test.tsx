/**
 * @jest-environment jsdom
 */

import { AlertInput } from '@/features/chat/components/alert-console/alert-input';
import { CHAT_MESSAGE_MAX_LENGTH } from '@/lib/chat-message-limits';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => true }));
jest.mock('@/features/chat/hooks/use-image-upload', () => ({
  useImageUpload: (): unknown => ({ uploadImage: jest.fn(), isPending: false }),
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

describe('answering an alert', () => {
  it('puts back only the part of a long message that was not sent', async () => {
    const first = `${'a'.repeat(CHAT_MESSAGE_MAX_LENGTH - 1)} `;
    const rest = 'Bitte beim Sanitätszelt melden.';
    const onSendMessage = jest
      .fn<Promise<void>, [string]>()
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(new Error('offline'));
    render(
      <AlertInput
        chatId="alert-1"
        recipient="Mungo"
        onSendMessage={onSendMessage}
        sending={false}
        locked={false}
        reopenAction={undefined}
        locale="de"
      />,
      { wrapper: createTestTrpc().wrapper },
    );

    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: `${first}${rest}` } });
    fireEvent.click(screen.getByRole('button', { name: 'Senden' }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(onSendMessage).toHaveBeenCalledTimes(2);
    expect(field).toHaveValue(rest);
  });

  it('offers to reopen a closed alert, and keeps the text that did not go out', async () => {
    const input = (locked: boolean): React.ReactElement => (
      <AlertInput
        chatId="alert-1"
        recipient="Mungo"
        onSendMessage={jest.fn().mockRejectedValue(new Error('closed meanwhile'))}
        sending={false}
        locked={locked}
        reopenAction={<button>Wiederöffnen</button>}
        locale="de"
      />
    );
    const { rerender } = render(input(false), { wrapper: createTestTrpc().wrapper });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Wir kommen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());

    rerender(input(true));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wiederöffnen' })).toBeInTheDocument();

    rerender(input(false));
    expect(screen.getByRole('textbox')).toHaveValue('Wir kommen');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
