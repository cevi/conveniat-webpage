import {
  auditLogin,
  checkSessionOfRequest,
  noteAdminPanelVisit,
  noteCallbackError,
  withFailedLoginAudit,
} from '@/features/next-auth/login-audit/session-audit';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { PAYLOAD_SECRET: 'a-secret-for-tests', GEOIP_DATABASE_PATH: '/nowhere' },
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  getRolesOfGroups: (): string[] => [],
}));
/** The cookies of the request, or undefined outside of one. */
let mockCookies: Record<string, string> | undefined;
jest.mock('next/headers', () => ({
  headers: (): Promise<Headers> => Promise.reject(new Error('outside a request')),
  cookies: (): Promise<unknown> =>
    mockCookies === undefined
      ? Promise.reject(new Error('outside a request'))
      : Promise.resolve({
          get: (name: string): { value: string } | undefined => {
            const value = mockCookies?.[name];
            return value === undefined ? undefined : { value };
          },
        }),
}));
jest.mock('next/server', () => ({
  after: (): never => {
    throw new Error('outside a request');
  },
}));

const mockFailed = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
const mockSessionEvent = jest.fn<Promise<string>, unknown[]>(() => Promise.resolve('id'));
jest.mock('@/features/next-auth/login-audit/login-events', () => ({
  recordFailedLogin: (...input: unknown[]): unknown => mockFailed(...input),
  recordSessionEvent: (...input: unknown[]): unknown => mockSessionEvent(...input),
  loginDetailsOf: (origin: unknown): unknown => origin,
}));
const mockRecordLogin = jest.fn<Promise<void>, unknown[]>(() =>
  Promise.reject(new Error('broken')),
);
const mockVisit = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
const ADMIN_GROUP = 105;
jest.mock('@/features/next-auth/login-audit/login-watch', () => ({
  recordLogin: (...input: unknown[]): unknown => mockRecordLogin(...input),
  recordAdminPanelVisit: (...input: unknown[]): unknown => mockVisit(...input),
  mayOpenAdminPanel: (groupIds: number[]): boolean => groupIds.includes(ADMIN_GROUP),
}));
jest.mock('payload', () => ({ getPayload: (): Promise<unknown> => Promise.resolve({}) }));
jest.mock('@payload-config', () => ({}), { virtual: true });

const CALLBACK = 'https://x.example/api/auth/callback/cevi-db';
const redirectTo = (location: string): Response =>
  new Response(null, { status: 302, headers: { location } });

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Waits for work that runs after the response, which reads the GeoIP file first. */
const until = async (isDone: () => boolean): Promise<void> => {
  for (let tries = 0; tries < 200 && !isDone(); tries++) await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCookies = undefined;
});

describe('withFailedLoginAudit', () => {
  it('records a callback that ends on the login page with an error, with what Auth.js hit', async () => {
    const handler = withFailedLoginAudit(() => {
      noteCallbackError('InvalidCheck');
      return Promise.resolve(redirectTo('https://x.example/login?error=Configuration'));
    });
    await handler(
      new Request(`${CALLBACK}?code=made-up&state=x`, {
        headers: { 'x-forwarded-for': '6.6.6.6', 'user-agent': 'curl/8.11.1' },
      }),
    );
    await until(() => mockFailed.mock.calls.length > 0);

    expect(mockFailed).toHaveBeenCalledWith({
      origin: expect.objectContaining({ browser: 'other', os: 'other' }) as unknown,
      failure: 'InvalidCheck',
      oauthError: undefined,
    });
  });

  it('records a login that Cevi.DB sent back as declined', async () => {
    const handler = withFailedLoginAudit(() =>
      Promise.resolve(redirectTo('https://x.example/login?error=Configuration')),
    );
    await handler(new Request(`${CALLBACK}?error=access_denied`));
    await until(() => mockFailed.mock.calls.length > 0);

    expect(mockFailed).toHaveBeenCalledWith(
      expect.objectContaining({ failure: 'aborted', oauthError: 'access_denied' }),
    );
  });

  it('records nothing for a login that returns to a page with an error parameter of its own', async () => {
    await withFailedLoginAudit(() =>
      Promise.resolve(redirectTo('https://x.example/anmeldung?error=missing-field')),
    )(new Request(`${CALLBACK}?code=c&state=s`));
    await flush();

    expect(mockFailed).not.toHaveBeenCalled();
  });

  it('records nothing for a login that worked or a request that is no callback', async () => {
    await withFailedLoginAudit(() => Promise.resolve(redirectTo('https://x.example/app')))(
      new Request(`${CALLBACK}?code=c&state=s`),
    );
    await withFailedLoginAudit(() =>
      Promise.resolve(redirectTo('https://x.example/login?error=Configuration')),
    )(new Request('https://x.example/api/auth/signin/cevi-db'));
    await flush();

    expect(mockFailed).not.toHaveBeenCalled();
  });
});

describe('auditLogin', () => {
  it('hands the token on, whatever the recording does', async () => {
    const token = { uuid: 'user-1', session_id: 'session-1', name: 'Pia Muster', group_ids: [] };
    expect(await auditLogin(token)).toBe(token);
    await until(() => mockRecordLogin.mock.calls.length > 0);
    expect(mockRecordLogin).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        userId: 'user-1',
        sessionId: 'session-1',
        isAdminPanelLogin: false,
      }),
    );
  });

  it.each([
    ['__Secure-authjs.callback-url', 'https://x.example/admin/collections/users', true],
    ['authjs.callback-url', 'http://localhost:3000/admin', true],
    ['__Secure-authjs.callback-url', 'https://x.example/app/schedule', false],
    ['__Secure-authjs.callback-url', 'https://x.example/administration', false],
  ])(
    'tells from the cookie %s=%s whether the login is into the admin panel',
    async (name, url, isAdminPanelLogin) => {
      mockCookies = { [name]: url };
      const token = await auditLogin({ uuid: 'user-1', session_id: 'session-1', group_ids: [] });
      await until(() => mockRecordLogin.mock.calls.length > 0);
      expect(mockRecordLogin).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ isAdminPanelLogin }),
      );
      expect(token.admin_panel_login === true).toBe(isAdminPanelLogin);
    },
  );
});

const appToken = (
  sessionId: string,
  groupIds = [ADMIN_GROUP],
): Parameters<typeof noteAdminPanelVisit>[0] => ({
  uuid: 'user-1',
  session_id: sessionId,
  name: 'Pia Muster',
  group_ids: groupIds,
});

describe('noteAdminPanelVisit', () => {
  const adminRequest = {
    pathname: '/admin/collections/users',
    headers: new Headers({ 'x-forwarded-for': '203.0.113.7', 'user-agent': 'curl/8.11.1' }),
    locale: 'fr',
  };
  const check = (
    pathname: string,
    token: Parameters<typeof noteAdminPanelVisit>[0],
  ): Promise<void> =>
    checkSessionOfRequest({ ...adminRequest, pathname }, () => {
      noteAdminPanelVisit(token);
      return Promise.resolve();
    });

  it('watches a session from the app at its first request to the admin panel, once', async () => {
    await check('/admin', appToken('app-session'));
    await check('/admin/collections/users', appToken('app-session'));
    await until(() => mockVisit.mock.calls.length > 0);
    await flush();

    expect(mockVisit).toHaveBeenCalledTimes(1);
    expect(mockVisit).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        userId: 'user-1',
        sessionId: 'app-session',
        locale: 'fr',
        origin: expect.objectContaining({ ip: '203.0.113.7' }) as unknown,
      }),
    );
  });

  const visitWith = async (sessionId: string, extra: Record<string, string>): Promise<void> => {
    const headers = new Headers(adminRequest.headers);
    for (const [name, value] of Object.entries(extra)) headers.set(name, value);
    await checkSessionOfRequest({ ...adminRequest, headers }, () => {
      noteAdminPanelVisit(appToken(sessionId));
      return Promise.resolve();
    });
  };

  it.each([
    ['a page load', { 'sec-fetch-mode': 'navigate' }],
    ['a page load in a browser without Sec-Fetch headers', {}],
    [
      'a navigation of the router inside the admin panel',
      { 'sec-fetch-mode': 'cors', referer: 'https://x.example/admin/collections/users' },
    ],
  ])('counts %s', async (_name, extra) => {
    await visitWith(`use-${_name}`, extra);
    await until(() => mockVisit.mock.calls.length > 0);

    expect(mockVisit).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'a prefetch of the router from a page of the app',
      { 'sec-fetch-mode': 'cors', referer: 'https://x.example/app/dashboard' },
    ],
    ['a fetch without a referer', { 'sec-fetch-mode': 'cors' }],
    ['a prefetch of the browser', { 'sec-fetch-mode': 'navigate', 'sec-purpose': 'prefetch' }],
    [
      'a prerender of the browser',
      { 'sec-fetch-mode': 'navigate', 'sec-purpose': 'prefetch;prerender' },
    ],
    ['a prefetch of an older browser', { purpose: 'prefetch' }],
  ])('ignores %s', async (_name, extra) => {
    await visitWith(`skip-${_name}`, extra);
    for (let tries = 0; tries < 20; tries++) await flush();

    expect(mockVisit).not.toHaveBeenCalled();
  });

  it('leaves sessions alone that logged in through the admin panel, or are not in it', async () => {
    await check('/admin', { ...appToken('admin-session'), admin_panel_login: true });
    await check('/app/schedule', appToken('elsewhere'));
    noteAdminPanelVisit(appToken('outside-the-proxy'));
    await check('/admin', appToken('no-rights', [1]));
    for (let tries = 0; tries < 20; tries++) await flush();

    expect(mockVisit).not.toHaveBeenCalled();
  });
});
