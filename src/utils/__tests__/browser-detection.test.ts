import { isIosDevice } from '@/utils/browser-detection';

const IPHONE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IPAD_MOBILE_USER_AGENT =
  'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
// iPadOS 13+ asks for the desktop site and presents as a Mac.
const IPAD_DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const MAC_USER_AGENT = IPAD_DESKTOP_USER_AGENT;
const WINDOWS_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const withNavigator = (userAgent: string, maxTouchPoints: number): void => {
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      userAgent,
      platform: userAgent.includes('Mac') ? 'MacIntel' : 'Win32',
      maxTouchPoints,
    },
    configurable: true,
  });
};

describe('isIosDevice', () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  it('recognises an iPhone', () => {
    withNavigator(IPHONE_USER_AGENT, 5);
    expect(isIosDevice()).toBe(true);
  });

  it('recognises an iPad in the mobile view', () => {
    withNavigator(IPAD_MOBILE_USER_AGENT, 5);
    expect(isIosDevice()).toBe(true);
  });

  it('recognises an iPad in the desktop view, which presents as a Mac with a touch screen', () => {
    withNavigator(IPAD_DESKTOP_USER_AGENT, 5);
    expect(isIosDevice()).toBe(true);
  });

  it('does not call a Mac an iOS device', () => {
    withNavigator(MAC_USER_AGENT, 0);
    expect(isIosDevice()).toBe(false);
  });

  it('does not call a Windows machine an iOS device', () => {
    withNavigator(WINDOWS_USER_AGENT, 0);
    expect(isIosDevice()).toBe(false);
  });
});
