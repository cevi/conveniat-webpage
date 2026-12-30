/**
 * @jest-environment jsdom
 */
import { ChatImage } from '@/features/chat/components/chat-view/message/chat-image';
import { ChatIdProvider } from '@/features/chat/context/chat-id-context';
import type { ChatImageDetails } from '@/lib/chat-images';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { rgbaToThumbHash } from 'thumbhash';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('next/navigation', () => ({ usePathname: (): string => '/app/chat/chat-cevi-uster' }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const KEY = 'chat-images/chat-cevi-uster/zeltplatz.jpg';

let isOnLine = true;
const setOnline = (online: boolean): void => {
  isOnLine = online;
  act(() => {
    onlineManager.setOnline(online);
    globalThis.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
};

beforeEach(() => {
  jest.spyOn(navigator, 'onLine', 'get').mockImplementation(() => isOnLine);
});
afterEach(() => {
  setOnline(true);
  jest.restoreAllMocks();
});

const renderImage = (
  sign: ProcedureHandler = () => ({ url: 'https://bucket/zeltplatz.jpg?signed=1' }),
  details?: ChatImageDetails,
): void => {
  const { wrapper: Trpc } = createTestTrpc({ 'chat.getDownloadUrl': sign });
  render(
    <Trpc>
      <ChatIdProvider chatId="chat-cevi-uster">
        <ChatImage url={KEY} details={details} />
      </ChatIdProvider>
    </Trpc>,
  );
};

const openButton = (): HTMLElement => screen.getByRole('button', { name: 'Bild gross anzeigen' });
const retryButton = (): Promise<HTMLElement> =>
  screen.findByRole('button', { name: /Bild nicht geladen/ });

describe('ChatImage', () => {
  it('has the shape of the photo before its URL is signed and keeps it once it failed', async () => {
    renderImage(undefined, { width: 1200, height: 1600 });
    expect(openButton()).toHaveStyle({ aspectRatio: '1200 / 1600' });

    fireEvent.error(await screen.findByRole('img'));

    expect(await retryButton()).toHaveStyle({ aspectRatio: '1200 / 1600' });
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('takes the shape of a photo without a saved size once it has loaded', async () => {
    renderImage();
    expect(openButton()).toHaveStyle({ aspectRatio: '1600 / 1200' });

    const photo = await screen.findByRole('img');
    Object.defineProperties(photo, {
      naturalWidth: { value: 900 },
      naturalHeight: { value: 1600 },
    });
    fireEvent.load(photo);

    expect(openButton()).toHaveStyle({ aspectRatio: '900 / 1600' });
  });

  it('shows the preview of the message only until the photo is there', async () => {
    const preview = btoa(String.fromCodePoint(...rgbaToThumbHash(1, 1, [200, 120, 60, 255])));
    renderImage(undefined, { width: 1200, height: 1600, preview });
    expect(openButton().style.backgroundImage).toContain('data:image/png');

    fireEvent.load(await screen.findByRole('img'));

    expect(openButton().style.backgroundImage).toBe('');
  });

  it('loads a failed photo again when the user asks for it', async () => {
    renderImage();
    fireEvent.error(await screen.findByRole('img'));

    fireEvent.click(await retryButton());

    expect(await screen.findByRole('img')).toBeInTheDocument();
  });

  it('loads a failed photo again once the network is back', async () => {
    renderImage();
    const photo = await screen.findByRole('img');
    setOnline(false);
    fireEvent.error(photo);
    expect(await retryButton()).toBeInTheDocument();

    setOnline(true);

    expect(await screen.findByRole('img')).toBeInTheDocument();
  });

  it('shows a photo it has no link for offline as not loaded, and loads it back online', async () => {
    setOnline(false);
    renderImage();
    expect(await retryButton()).toBeInTheDocument();

    setOnline(true);

    expect(await screen.findByRole('img')).toBeInTheDocument();
  });

  it('asks for the link again when signing it failed', async () => {
    let refuses = true;
    renderImage(() => {
      if (refuses) throw testTrpcError('INTERNAL_SERVER_ERROR');
      return { url: 'https://bucket/zeltplatz.jpg?signed=2' };
    });
    const retry = await retryButton();
    refuses = false;

    fireEvent.click(retry);

    expect(await screen.findByRole('img')).toBeInTheDocument();
  });
});
