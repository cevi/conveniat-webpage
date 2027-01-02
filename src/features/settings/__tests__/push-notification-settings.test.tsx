/**
 * @jest-environment jsdom
 */

import { NativePushProvider } from '@/components/native-push-provider';
import { PushNotificationSettings } from '@/features/settings/push-notification-settings';
import { writePreference } from '@/lib/preferences';
import { createTestTrpc } from '@/trpc/test-trpc';
import { assignLocation } from '@/utils/assign-location';
import { handleLogin } from '@/utils/login-handler';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React, { Activity } from 'react';

jest.mock('@/utils/assign-location', () => ({ assignLocation: jest.fn() }));

const mockCapture = jest.fn();
jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { capture: (...parameters: unknown[]): unknown => mockCapture(...parameters) },
}));

const mockPush = jest.fn();
const mockRouter = { push: mockPush };
jest.mock('next/navigation', () => ({
  useRouter: (): { push: jest.Mock } => mockRouter,
}));

jest.mock('@/utils/login-handler', () => ({ handleLogin: jest.fn() }));
let mockAuthStatus = 'authenticated';
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => mockAuthStatus }));
jest.mock('@/hooks/use-push-notification-state', () => ({
  usePushNotificationState: (): Record<string, unknown> => ({
    isChecked: true,
    isSupported: false,
    isSubscribed: false,
    isLoading: false,
    errorMessage: undefined,
    isBlocked: false,
    toggleSubscription: jest.fn(),
  }),
}));

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const mockMarkInteracted = jest.fn();
const mockRegisterDevice = jest.fn();

let showSettings: (shown: boolean) => void;

/** Next.js keeps the settings page, hidden, after the user left it. */
const SettingsRoute: React.FC = () => {
  const [isShown, setIsShown] = React.useState(true);
  React.useEffect(() => {
    showSettings = setIsShown;
  }, []);
  return (
    <Activity mode={isShown ? 'visible' : 'hidden'}>
      <PushNotificationSettings locale="de" />
    </Activity>
  );
};

const dispatchNativeEvent = async (type: string, payload: unknown): Promise<void> => {
  await act(async () => {
    globalThis.dispatchEvent(
      new CustomEvent('app-webview-native-push-event', { detail: { type, payload } }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const tapNotification = (): Promise<void> =>
  dispatchNativeEvent('native-push-open', {
    data: { url: '/app/schedule', notificationId: 'log' },
  });

const renderShell = async (): Promise<void> => {
  const { wrapper } = createTestTrpc({
    'nativePush.registerDevice': mockRegisterDevice,
    'nativePush.unregisterDevice': jest.fn(),
    'pushTracking.markInteracted': mockMarkInteracted,
    'pushTracking.markDelivered': jest.fn(),
    'pushSwitches.getPushSwitches': jest.fn().mockResolvedValue({}),
    'schedule.reminders.getReminderSettings': jest.fn().mockResolvedValue({}),
  });
  render(
    <NativePushProvider>
      <SettingsRoute />
    </NativePushProvider>,
    { wrapper },
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('PushNotificationSettings in the native app', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthStatus = 'authenticated';
    localStorage.clear();
    sessionStorage.clear();
    writePreference('native-push-opted-out', false);
    mockRegisterDevice.mockResolvedValue({ success: true });
    mockPush.mockImplementation((target: string) => {
      globalThis.history.pushState({}, '', target);
      showSettings(false);
    });
    globalThis.history.replaceState({}, '', '/app/settings/push');
    Object.defineProperty(navigator, 'userAgent', { value: 'KonektaApp/1.0', configurable: true });
    globalThis.AppWebViewNativePush = {
      getStatus: jest.fn(),
      requestPermission: jest.fn(),
      deleteToken: jest.fn(),
      openSettings: jest.fn(),
    };
  });

  afterEach(() => {
    globalThis.AppWebViewNativePush = undefined;
  });

  it('stays open when the user returns after tapping a notification there', async () => {
    await renderShell();
    await tapNotification();
    expect(mockPush).toHaveBeenCalledWith('/app/schedule');

    await act(async () => {
      globalThis.history.pushState({}, '', '/app/settings/push');
      showSettings(true);
      await Promise.resolve();
    });

    expect(assignLocation).not.toHaveBeenCalled();
  });

  it('opens and reports a notification tapped there once', async () => {
    await renderShell();

    await tapNotification();

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockMarkInteracted).toHaveBeenCalledTimes(1);
    expect(
      mockCapture.mock.calls.filter(([event]) => event === 'push_notification_opened'),
    ).toHaveLength(1);
  });

  it('shows push as on once the app reported a token', async () => {
    await renderShell();

    await dispatchNativeEvent('native-push-status', {
      authorizationLabel: 'authorized',
      hasToken: true,
    });
    await dispatchNativeEvent('native-push-token', { token: 'token', platform: 'android' });

    expect(screen.getByRole('switch', { name: 'Push erlauben' })).toBeChecked();
  });

  it('stays on after a start without a network, for a phone the server knows', async () => {
    writePreference('native-push-registered-token', 'token');
    mockRegisterDevice.mockRejectedValue(new TypeError('Failed to fetch'));
    await renderShell();

    await dispatchNativeEvent('native-push-status', {
      authorizationLabel: 'authorized',
      hasToken: true,
    });
    await dispatchNativeEvent('native-push-token', { token: 'token', platform: 'android' });

    expect(screen.getByText('Auf diesem Gerät an')).toBeInTheDocument();
  });

  it('sends a guest who turns push on straight to the Cevi.DB login and back here', async () => {
    mockAuthStatus = 'unauthenticated';
    await renderShell();
    await dispatchNativeEvent('native-push-status', {
      authorizationLabel: 'authorized',
      hasToken: true,
    });

    fireEvent.click(screen.getByRole('switch'));

    expect(handleLogin).toHaveBeenCalledWith(undefined, expect.any(Function), undefined);
  });

  it('asks the app for the status again every time it is shown', async () => {
    await renderShell();
    const getStatus = jest.mocked(globalThis.AppWebViewNativePush?.getStatus);
    act(() => showSettings(false));
    getStatus?.mockClear();

    act(() => showSettings(true));

    expect(getStatus).toHaveBeenCalledTimes(1);
  });
});
