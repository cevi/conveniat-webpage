/**
 * @jest-environment jsdom
 */

import { isDownloadDone } from '@/hooks/use-offline-download';
import { useSavedContentLanguage } from '@/hooks/use-saved-content-language';
import { syncAllOfflineData } from '@/lib/chat-sync';
import { readPreference, writePreference } from '@/lib/preferences';
import { createTestTrpc } from '@/trpc/test-trpc';
import { rememberLanguageChoice } from '@/utils/switch-language';
import { act, renderHook } from '@testing-library/react';

jest.mock('@/lib/chat-sync', () => ({ syncAllOfflineData: jest.fn(() => Promise.resolve()) }));
jest.mock('@/hooks/use-offline-download', () => ({ isDownloadDone: jest.fn() }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
const mockPreferences = new Map<string, unknown>();
jest.mock('@/lib/preferences', () => ({
  readPreference: jest.fn((key: string) => mockPreferences.get(key) ?? false),
  writePreference: jest.fn((key: string, value: unknown) => mockPreferences.set(key, value)),
}));

const start = async (): Promise<void> => {
  const { unmount } = renderHook(() => useSavedContentLanguage('de'), {
    wrapper: createTestTrpc({}).wrapper,
  });
  await act(() => jest.advanceTimersByTimeAsync(5000));
  unmount();
};

describe('the data saved for offline use after a switch of the language', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPreferences.clear();
    rememberLanguageChoice('de');
    mockPreferences.clear();
    jest.mocked(syncAllOfflineData).mockReset().mockResolvedValue();
    jest.mocked(isDownloadDone).mockResolvedValue(true);
  });
  afterEach(() => jest.useRealTimers());

  it('is loaded again', async () => {
    rememberLanguageChoice('fr');
    await start();

    expect(syncAllOfflineData).toHaveBeenCalledTimes(1);
    expect(readPreference('offline-data-sync-pending')).toBe(false);
  });

  it('is left to the next start when it could not be had', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(syncAllOfflineData).mockRejectedValueOnce(new Error('Failed to fetch'));
    rememberLanguageChoice('fr');
    await start();

    expect(writePreference).toHaveBeenLastCalledWith('offline-data-sync-pending', true);
  });

  it('is not downloaded for a reader who declined the download', async () => {
    jest.mocked(isDownloadDone).mockResolvedValue(false);
    rememberLanguageChoice('fr');
    await start();

    expect(syncAllOfflineData).not.toHaveBeenCalled();
    expect(readPreference('language-switched')).toBe(false);
  });

  it('is left alone without a switch', async () => {
    rememberLanguageChoice('de');
    await start();

    expect(syncAllOfflineData).not.toHaveBeenCalled();
  });
});
