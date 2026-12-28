/**
 * @jest-environment jsdom
 */
import { OfflineContentEntrypointComponent } from '@/features/onboarding/components/offline-content-component';
import type { OfflineDownloadStatus } from '@/hooks/use-offline-download';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen } from '@testing-library/react';

const mockStartDownload = jest.fn();
let mockStatus: OfflineDownloadStatus;

jest.mock('next/navigation', () => ({
  useRouter: (): { prefetch: jest.Mock } => ({ prefetch: jest.fn() }),
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/lib/chat-sync', () => ({ syncAllOfflineData: jest.fn() }));
jest.mock('@/hooks/use-offline-download', () => ({
  useOfflineDownload: (): object => ({
    status: mockStatus,
    progress: { total: 0, current: 0 },
    startDownload: mockStartDownload,
  }),
}));

describe('the offline download of the onboarding', () => {
  const renderStep = (): jest.Mock => {
    const callback = jest.fn();
    const { wrapper } = createTestTrpc();
    render(<OfflineContentEntrypointComponent callback={callback} locale="de" />, { wrapper });
    return callback;
  };

  it('says that it failed, and offers another try or going on without', () => {
    mockStatus = 'error';
    const callback = renderStep();

    expect(screen.getByRole('alert').textContent).toContain('Download fehlgeschlagen');
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(mockStartDownload).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Nicht jetzt' }));
    expect(callback).toHaveBeenCalledWith(false);
  });

  it('lets the user go on while a slow download still runs', () => {
    mockStatus = 'downloading';
    const callback = renderStep();

    fireEvent.click(screen.getByRole('button', { name: 'Nicht jetzt' }));

    expect(callback).toHaveBeenCalledWith(false);
  });
});
