/**
 * @jest-environment jsdom
 */

import { BlockShareButton } from '@/features/schedule/components/block-share-button';
import { fetchCeviQrCodeSvg } from '@/lib/cevi-qr-code';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://app.example' },
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/lib/cevi-qr-code', () => ({ fetchCeviQrCodeSvg: jest.fn() }));

const fetchCode = jest.mocked(fetchCeviQrCodeSvg);
const URL_OF_BLOCK = 'https://app.example/app/schedule?id=block';

const setNavigator = (value: Partial<Navigator>): void => {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
};

const QUARTIER = { id: 'q1', title: 'Quartier 1' };

const openSheet = (location: unknown = QUARTIER): void => {
  const entry = {
    id: 'block',
    title: 'Eröffnungsspiel',
    timeslot: { date: '2027-07-26T12:00:00.000Z', time: '14:30 - 16:00' },
    location,
  } as React.ComponentProps<typeof BlockShareButton>['entry'];
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BlockShareButton entry={entry} locale="de" />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Teilen' }));
};

const clipboardWith = (writeText: jest.Mock): Partial<Navigator> => ({
  clipboard: { writeText } as unknown as Clipboard,
});

describe('BlockShareButton', () => {
  beforeEach(() => {
    fetchCode.mockReset().mockResolvedValue('<svg/>');
    setNavigator({});
  });
  afterEach(() => act(() => onlineManager.setOnline(true)));

  it('shows the code of the block’s address, and what the block is', async () => {
    openSheet();

    expect(
      await screen.findByRole('img', { name: 'QR-Code zu «Eröffnungsspiel»' }),
    ).toBeInTheDocument();
    expect(fetchCode.mock.calls[0]?.[0]).toBe(URL_OF_BLOCK);
    expect(screen.getByText('Mo, 26. Juli · 14:30 · Quartier 1')).toBeInTheDocument();
  });

  it.each([null, 'only-an-id'])('leaves out a place it does not know (%s)', (location) => {
    openSheet(location);
    expect(screen.getByText('Mo, 26. Juli · 14:30')).toBeInTheDocument();
  });

  it('says that the code failed, still copies, and loads it on a retry', async () => {
    const writeText = jest.fn(async (): Promise<void> => {});
    setNavigator(clipboardWith(writeText));
    fetchCode.mockRejectedValueOnce(new Error('503'));
    openSheet();

    expect(await screen.findByText('QR-Code nicht geladen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Link kopieren' }));
    expect(await screen.findByRole('button', { name: 'Link kopiert' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(URL_OF_BLOCK);

    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByRole('img')).toBeInTheDocument();
  });

  it('opens without signal, says so, and loads the code once there is one', async () => {
    act(() => onlineManager.setOnline(false));
    openSheet();

    expect(screen.getByText(/Der QR-Code konnte nicht geladen werden/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Link kopieren' })).toBeInTheDocument();

    act(() => onlineManager.setOnline(true));
    expect(await screen.findByRole('img')).toBeInTheDocument();
  });

  it('says so when copying fails', async () => {
    openSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Link kopieren' }));
    expect(await screen.findByRole('button', { name: 'Nicht kopiert' })).toBeInTheDocument();
  });

  it('offers no sending where there is no share window', () => {
    openSheet();
    expect(screen.queryByRole('button', { name: 'Link senden' })).toBeNull();
  });

  it('takes closing the share window as an answer, and copies nothing', async () => {
    const writeText = jest.fn();
    const share = jest.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    setNavigator({ ...clipboardWith(writeText), share });
    openSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Link senden' }));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: URL_OF_BLOCK })),
    );
    await act(async () => {});

    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Link senden' })).toBeInTheDocument();
  });

  it('says so when the share window does not open', async () => {
    setNavigator({
      share: jest.fn().mockRejectedValue(new DOMException('refused', 'NotAllowedError')),
    });
    openSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Link senden' }));
    expect(await screen.findByRole('button', { name: 'Nicht gesendet' })).toBeInTheDocument();
  });
});
