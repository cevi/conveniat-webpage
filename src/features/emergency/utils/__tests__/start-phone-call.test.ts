/**
 * @jest-environment jsdom
 */
import { startPhoneCall } from '@/features/emergency/utils/start-phone-call';
import { assignLocation } from '@/utils/assign-location';

jest.mock('@/utils/assign-location', () => ({ assignLocation: jest.fn() }));

const TEL_HREF = 'tel:+41790000000';

const openedIn = (userAgent: string): void => {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
};

describe('startPhoneCall', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(assignLocation).mockClear();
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
  ])('goes to the number in %s', (_place, userAgent) => {
    openedIn(userAgent);

    startPhoneCall(TEL_HREF);

    expect(assignLocation).toHaveBeenCalledWith(TEL_HREF);
    expect(document.querySelector('iframe')).toBeNull();
  });
});
