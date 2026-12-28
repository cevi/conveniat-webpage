/**
 * @jest-environment jsdom
 */
import { NativePushSubscriptionManager } from '@/features/onboarding/components/native-push-subscription-manager';
import { act, fireEvent, render, screen } from '@testing-library/react';

const mockPreferences = new Map<string, unknown>();
jest.mock('@/lib/preferences', () => ({
  readPreference: (key: string): unknown => mockPreferences.get(key) ?? false,
  writePreference: (key: string, value: unknown): unknown => mockPreferences.set(key, value),
}));

const requestPermission = jest.fn();
const sendFromApp = (type: string, payload: object = {}): void =>
  act(() => {
    globalThis.dispatchEvent(
      new CustomEvent('app-webview-native-push-event', { detail: { type, payload } }),
    );
  });
const tapTurnOn = (): boolean =>
  fireEvent.click(screen.getByRole('button', { name: 'Push einschalten' }));

describe('the push step in the native app', () => {
  const callback = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockPreferences.clear();
    globalThis.AppWebViewNativePush = {
      getStatus: jest.fn(),
      requestPermission,
      deleteToken: jest.fn(),
      openSettings: jest.fn(),
    };
  });
  afterEach(() => {
    jest.useRealTimers();
    globalThis.AppWebViewNativePush = undefined;
  });

  it('asks on a fresh Android phone, which reports push as denied before it ever asked', () => {
    render(<NativePushSubscriptionManager callback={callback} locale="de" />);
    sendFromApp('native-push-status', { authorizationLabel: 'denied' });

    tapTurnOn();
    expect(requestPermission).toHaveBeenCalled();

    sendFromApp('native-push-status', { authorizationLabel: 'authorized' });
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('leads to the settings when the phone refuses to ask', () => {
    render(<NativePushSubscriptionManager callback={callback} locale="de" />);
    tapTurnOn();
    sendFromApp('native-push-status', { authorizationLabel: 'denied' });

    expect(screen.getByRole('button', { name: 'Einstellungen öffnen' })).toBeTruthy();
    expect(callback).not.toHaveBeenCalled();
  });

  it('does not wait forever for an app that never answers', () => {
    render(<NativePushSubscriptionManager callback={callback} locale="de" />);
    tapTurnOn();
    act(() => jest.advanceTimersByTime(15_000));

    expect(screen.getByRole('alert').textContent).toContain('liess sich nicht einschalten');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Push einschalten' }).disabled,
    ).toBe(false);
  });

  it('asks the next person where the one before turned push off', () => {
    mockPreferences.set('native-push-opted-out', true);
    render(<NativePushSubscriptionManager callback={callback} locale="de" />);
    sendFromApp('native-push-status', { authorizationLabel: 'authorized' });
    expect(callback).not.toHaveBeenCalled();

    tapTurnOn();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(mockPreferences.get('native-push-opted-out')).toBe(false);
  });
});
