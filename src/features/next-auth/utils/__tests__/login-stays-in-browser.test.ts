import { keepLoginInBrowser } from '@/features/next-auth/utils/login-stays-in-browser';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://conveniat27.ch' },
}));

const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const APP_WEBVIEW =
  'Mozilla/5.0 (Linux; Android 17; Pixel; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Conveniat27App/1.0';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPHONE_APP =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KonektaApp/1.0';
const DESKTOP_SITE =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const CALLBACK = '/api/auth/callback/cevi-db?code=the-code&state=attempt-1';

const request = (userAgent: string, path = CALLBACK): Request =>
  new Request(`http://internal:3000${path}`, { headers: { 'user-agent': userAgent } });

const redirectTo = (location: string): Response => {
  const headers = new Headers({ location });
  headers.append('set-cookie', 'session-token=abc; Path=/; HttpOnly');
  headers.append('set-cookie', 'pkce=; Path=/; Max-Age=0');
  return new Response(undefined, { status: 302, headers });
};

describe('keepLoginInBrowser', () => {
  it.each([
    ['Chrome on Android', ANDROID_CHROME],
    ['Chrome on Android with "Desktop site"', DESKTOP_SITE],
    ['Safari on an iPhone', IPHONE],
  ])('ends the redirects in %s, and keeps the cookies of the login', async (_case, userAgent) => {
    const response = keepLoginInBrowser(
      request(userAgent),
      redirectTo('https://conveniat27.ch/app/chat?id=1#last'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.getSetCookie()).toEqual([
      'session-token=abc; Path=/; HttpOnly',
      'pkce=; Path=/; Max-Age=0',
    ]);
    expect(await response.text()).toContain(
      `history.replaceState(null,'',"/app/chat?id=1#last");location.reload()`,
    );
  });

  it.each([
    ['the Android app', APP_WEBVIEW, CALLBACK, 'https://conveniat27.ch/app/dashboard'],
    ['the iPhone app', IPHONE_APP, CALLBACK, 'https://conveniat27.ch/app/dashboard'],
    ['the start of a login', ANDROID_CHROME, '/api/auth/signin', 'https://conveniat27.ch/login'],
    ['a target on another website', ANDROID_CHROME, CALLBACK, 'https://db.cevi.ch/'],
  ])('leaves the redirect alone for %s', (_case, userAgent, path, location) => {
    const response = redirectTo(location);

    expect(keepLoginInBrowser(request(userAgent, path), response)).toBe(response);
  });

  it('does not let the target break out of the script or the attribute', async () => {
    const response = keepLoginInBrowser(
      request(ANDROID_CHROME),
      redirectTo('https://conveniat27.ch/app?x=1&y=2#</script><script>alert(1)</script>"'),
    );

    const page = await response.text();
    expect(page.match(/<\/script>/g)).toHaveLength(1);
    expect(page).not.toContain('<script>alert');
  });
});
