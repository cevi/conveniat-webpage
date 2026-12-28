/**
 * @jest-environment jsdom
 */
import { startPhoneCall } from '@/features/emergency/utils/start-phone-call';

const TEL_HREF = 'tel:+41790000000';

const openedIn = (userAgent: string): void => {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
};

describe('startPhoneCall', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('dials from a hidden frame in the Android app, so the page cannot be replaced', () => {
    openedIn('Mozilla/5.0 (Linux; Android 16) Chrome/140.0 Mobile Conveniat27App/1.0');

    startPhoneCall(TEL_HREF);

    const frame = document.querySelector('iframe');
    expect(frame?.getAttribute('src')).toBe(TEL_HREF);
    expect(frame?.hidden).toBe(true);

    jest.runAllTimers();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it.each([
    ['a browser', 'Mozilla/5.0 (Linux; Android 16) Chrome/140.0 Mobile'],
    ['the iPhone app', 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Conveniat27App/1.0'],
  ])('uses no frame in %s', (_place, userAgent) => {
    openedIn(userAgent);
    // jsdom cannot leave a page and reports the attempt as an error
    jest.spyOn(console, 'error').mockReturnValue();

    startPhoneCall(TEL_HREF);

    expect(document.querySelector('iframe')).toBeNull();
  });
});
