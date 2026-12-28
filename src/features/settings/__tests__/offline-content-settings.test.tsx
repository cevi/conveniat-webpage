/**
 * @jest-environment jsdom
 */
import { OfflineContentSettings } from '@/features/settings/offline-content-settings';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen } from '@testing-library/react';

const mockStartDownload = jest.fn();
let mockHasEarlierDownload = false;

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/lib/chat-sync', () => ({ syncAllOfflineData: jest.fn() }));
jest.mock('@/hooks/use-offline-download', () => ({
  useOfflineDownload: (): object => ({
    status: 'error',
    progress: { total: 0, current: 0 },
    hasEarlierDownload: mockHasEarlierDownload,
    startDownload: mockStartDownload,
    deleteContent: jest.fn(),
  }),
}));

describe('a failed offline download in the settings', () => {
  const renderSettings = (): void => {
    const { wrapper } = createTestTrpc();
    render(<OfflineContentSettings locale="de" />, { wrapper });
  };

  it('says so, leaves the switch off and offers another try', () => {
    mockHasEarlierDownload = false;
    renderSettings();

    expect(screen.getByRole('alert').textContent).toContain('Download fehlgeschlagen');
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Nochmals versuchen' }));
    expect(mockStartDownload).toHaveBeenCalledTimes(1);
  });

  it('says that an earlier download is still there, and leaves the switch on', () => {
    mockHasEarlierDownload = true;
    renderSettings();

    expect(screen.getByRole('alert').textContent).toContain('Dein früherer Download ist noch da');
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  });
});
