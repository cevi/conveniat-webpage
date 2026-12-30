/**
 * @jest-environment jsdom
 */

jest.mock('maplibre-gl', () => ({}));
jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock('@/features/chat/context/chat-id-context', () => ({ useChatId: (): string => 'chat' }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

import { MessageQuote } from '@/features/chat/components/chat-view/message/message-quote';
import type { QuotedMessageDescription } from '@/features/chat/utils/quoted-snippet';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, fireEvent, render, waitFor } from '@testing-library/react';

const BLOCK_ID = '6650c1f2a9e47d0013b8a5e4';
const link = `https://conveniat27.ch/app/schedule?id=${BLOCK_ID}`;

const renderQuote = (quoted: QuotedMessageDescription, isCompact = false): HTMLElement =>
  render(<MessageQuote title="Du" quoted={quoted} locale="de" isCompact={isCompact} />, {
    wrapper: createTestTrpc({
      'schedule.getScheduleEntries': () => [
        {
          id: BLOCK_ID,
          title: 'Turnierformen',
          timeslot: { date: '2027-07-27', time: '14:45 - 16:15' },
        },
      ],
      'chat.getDownloadUrl': () => ({ url: 'https://example.org/signed.jpg' }),
    }).wrapper,
  }).container;

describe('MessageQuote', () => {
  it('names the block a quoted link leads to, not its address', async () => {
    const container = renderQuote({ text: link });
    await waitFor(() => expect(container.textContent).toBe('DuTurnierformen'));
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('says above the composer when the block takes place', async () => {
    const container = renderQuote({ text: link }, true);
    await waitFor(() =>
      expect(container.textContent).toMatch(/^DuTurnierformen · Di.*27.*14:45–16:15$/),
    );
  });

  it('keeps the words around a link', async () => {
    const container = renderQuote({ text: `Kommst du? ${link}` });
    await waitFor(() => expect(container.textContent).toBe('DuKommst du? Turnierformen'));
  });

  it('keeps the address of a target nobody knows', () => {
    const unknown = link.replace(BLOCK_ID, '6650c1f2a9e47d0013b8a5e5');
    expect(renderQuote({ text: unknown }).textContent).toBe(`Du${unknown}`);
  });

  it('shows a quoted upload small, from its signed address', async () => {
    const container = renderQuote({ text: 'Bild', icon: 'image', imageUrl: 'chat-images/a.jpg' });
    await waitFor(() =>
      expect(container.querySelector('img')?.src).toBe('https://example.org/signed.jpg'),
    );
  });

  it('shows no broken image when a quoted upload fails, and loads it once online again', async () => {
    const onLine = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const container = renderQuote({ text: 'Bild', icon: 'image', imageUrl: '/zeltplatz.jpg' });
    const photo = container.querySelector('img');
    if (photo === null) throw new Error('the quote shows no image');

    fireEvent.error(photo);
    expect(container.querySelector('img')).toBeNull();

    onLine.mockReturnValue(true);
    act(() => void globalThis.dispatchEvent(new Event('online')));
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull());
    onLine.mockRestore();
  });
});
