/**
 * @jest-environment jsdom
 */
import { PushNotificationNotSupported } from '@/features/onboarding/components/push-notification-not-supported';
import { render, screen } from '@testing-library/react';

const IPHONE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const setUserAgent = (userAgent: string): void => {
  Object.defineProperty(globalThis.navigator, 'userAgent', {
    value: userAgent,
    configurable: true,
  });
};

/**
 * iOS delivers push only to the app a page was added to the Home Screen as, so a Safari tab has
 * a way out of "not supported" that no other browser has (#2193).
 */
describe('the push step of a browser without push', () => {
  const originalUserAgent = globalThis.navigator.userAgent;

  beforeAll(() => {
    // neither test runs as an installed app
    Object.defineProperty(globalThis, 'matchMedia', {
      configurable: true,
      value: () => ({
        matches: false,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }),
    });
  });

  afterAll(() => {
    Reflect.deleteProperty(globalThis, 'matchMedia');
  });

  afterEach(() => {
    setUserAgent(originalUserAgent);
  });

  it('points an iPhone at the Home Screen', () => {
    setUserAgent(IPHONE_USER_AGENT);

    render(<PushNotificationNotSupported locale="de" onSkip={jest.fn()} />);

    expect(screen.getByText(/Home-Bildschirm/)).toBeTruthy();
  });

  it('says only that the browser lacks push where the Home Screen does not help', () => {
    setUserAgent(DESKTOP_USER_AGENT);

    render(<PushNotificationNotSupported locale="de" onSkip={jest.fn()} />);

    expect(screen.getByText(/nicht unterstützt/)).toBeTruthy();
    expect(screen.queryByText(/Home-Bildschirm/)).toBeNull();
  });
});
