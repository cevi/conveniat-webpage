/**
 * @jest-environment jsdom
 */
import { PushReminder } from '@/features/onboarding/components/push-reminder';
import { createTestTrpc } from '@/trpc/test-trpc';
import { getPushSubscription } from '@/utils/push-notifications/push-manager-utils';
import { subscribeToPushNotifications } from '@/utils/push-notifications/push-subscription';
import { announcePushSubscriptionChange } from '@/utils/push-notifications/push-subscription-changed';
import type { RenderResult } from '@testing-library/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
let mockAuthStatus = 'authenticated';
// a browser without push, unless a test gives it a subscription
const withoutSubscription = (): Promise<undefined> => Promise.resolve() as Promise<undefined>;
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => mockAuthStatus }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
const nativePush = {
  status: 'unknown',
  isOptedOut: false,
  isRegisteredOnBackend: false,
  hasRegistrationFailed: false,
};
let mockNativePush = nativePush;
jest.mock('@/components/native-push-provider', () => ({
  useNativePushState: (): unknown => mockNativePush,
}));
let mockIsNative = false;
jest.mock('@/utils/standalone-check', () => ({
  isNativeAppWebView: (): boolean => mockIsNative,
  isPWAStandalone: (): boolean => true,
}));
jest.mock('@/hooks/use-service-worker-status', () => ({
  useServiceWorkerStatus: (): unknown => ({ isReady: true, error: undefined }),
}));
jest.mock('@/utils/push-notifications/push-manager-utils', () => ({
  isPushSupported: (): boolean => true,
  getPushSubscription: jest.fn(),
}));
jest.mock('@/utils/push-notifications/push-subscription', () => ({
  subscribeToPushNotifications: jest.fn(),
  unsubscribeFromPushNotifications: jest.fn(),
}));

const getPhonePushStatus = jest.fn();
const renderReminder = (): RenderResult => {
  const { wrapper } = createTestTrpc({ 'nativePush.getPhonePushStatus': getPhonePushStatus });
  return render(<PushReminder locale="de" />, { wrapper });
};

const row = (): HTMLElement | null => screen.queryByRole('button', { name: /^Push ist aus/ });
const openSheet = async (): Promise<void> => {
  fireEvent.click(await screen.findByRole('button', { name: /^Push ist aus/ }));
  await settle();
};
const settle = (): Promise<void> =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

describe('the push reminder on Home', () => {
  beforeEach(() => {
    mockAuthStatus = 'authenticated';
    mockIsNative = false;
    mockNativePush = nativePush;
    getPhonePushStatus.mockReset().mockResolvedValue({ hasActivePhone: false });
    Object.assign(globalThis, { Notification: { permission: 'default' } });
    jest.mocked(getPushSubscription).mockReset().mockImplementation(withoutSubscription);
    jest.mocked(subscribeToPushNotifications).mockReset();
  });

  it('shows nothing to somebody who has push, or to a guest', async () => {
    jest.mocked(getPushSubscription).mockResolvedValue({} as PushSubscription);
    const { unmount } = renderReminder();
    await settle();
    expect(row()).toBeNull();
    unmount();

    jest.mocked(getPushSubscription).mockImplementation(withoutSubscription);
    mockAuthStatus = 'unauthenticated';
    renderReminder();
    await settle();
    expect(row()).toBeNull();
  });

  it('turns push on in its sheet and is gone afterwards', async () => {
    jest.mocked(subscribeToPushNotifications).mockImplementation(() => {
      jest.mocked(getPushSubscription).mockResolvedValue({} as PushSubscription);
      announcePushSubscriptionChange();
      return Promise.resolve({} as PushSubscription);
    });
    renderReminder();
    await openSheet();

    const turnOn = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Push einschalten',
    });
    await waitFor(() => expect(turnOn.disabled).toBe(false));
    fireEvent.click(turnOn);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(row()).toBeNull();
  });

  it('keeps the sheet while the server still stores the subscription', async () => {
    jest.mocked(subscribeToPushNotifications).mockImplementation(() => {
      jest.mocked(getPushSubscription).mockResolvedValue({} as PushSubscription);
      return new Promise(() => {});
    });
    renderReminder();
    await openSheet();
    const turnOn = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Push einschalten',
    });
    await waitFor(() => expect(turnOn.disabled).toBe(false));
    fireEvent.click(turnOn);
    // closing the browser's prompt gives the page its focus back
    fireEvent.focus(globalThis as unknown as Window);
    await settle();

    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('stays until push is on, also on the next visit, and offers no way to dismiss it', async () => {
    const { unmount } = renderReminder();
    await openSheet();
    expect(screen.queryByRole('button', { name: 'Ohne Push weiter' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Schliessen' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(row()).not.toBeNull();
    unmount();

    renderReminder();
    await waitFor(() => expect(row()).not.toBeNull());
  });

  it('shows nothing in a browser while the phone of the user gets push', async () => {
    getPhonePushStatus.mockResolvedValue({ hasActivePhone: true });
    renderReminder();
    await settle();
    expect(row()).toBeNull();
  });

  it('shows the row when the server does not say whether the phone gets push', async () => {
    getPhonePushStatus.mockRejectedValue(new Error('down'));
    renderReminder();
    await waitFor(() => expect(row()).not.toBeNull());
  });

  it('follows the native app: silent until it answers, a row while push is blocked', async () => {
    mockIsNative = true;
    const { rerender } = renderReminder();
    await settle();
    expect(row()).toBeNull();

    mockNativePush = { ...nativePush, status: 'denied' };
    rerender(<PushReminder locale="de" />);
    await openSheet();
    expect(screen.queryByRole('dialog')).not.toBeNull();

    // allowed in the phone's settings
    mockNativePush = { ...nativePush, status: 'granted' };
    rerender(<PushReminder locale="de" />);
    // until the server has the token, nothing arrives
    expect(screen.queryByRole('dialog')).not.toBeNull();

    mockNativePush = { ...nativePush, status: 'granted', isRegisteredOnBackend: true };
    rerender(<PushReminder locale="de" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(row()).toBeNull();
  });

  it('offers another try when the server never stored the token of the phone', async () => {
    mockIsNative = true;
    const getStatus = jest.fn();
    globalThis.AppWebViewNativePush = {
      getStatus,
      requestPermission: jest.fn(),
      deleteToken: jest.fn(),
      openSettings: jest.fn(),
    };
    mockNativePush = { ...nativePush, status: 'granted', hasRegistrationFailed: true };
    renderReminder();
    await openSheet();

    expect(screen.getByRole('alert').textContent).toContain('liess sich nicht einschalten');
    fireEvent.click(screen.getByRole('button', { name: 'Push einschalten' }));
    expect(getStatus).toHaveBeenCalled();
    globalThis.AppWebViewNativePush = undefined;
  });
});
