import {
  auditLogin,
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
jest.mock('@/features/next-auth/login-audit/login-watch', () => ({
  recordLogin: (...input: unknown[]): unknown => mockRecordLogin(...input),
}));
const mockAdminModeEvent = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/features/next-auth/admin-mode/admin-mode-events', () => ({
  recordAdminModeEvent: (...input: unknown[]): unknown => mockAdminModeEvent(...input),
}));
jest.mock('@/features/next-auth/admin-mode/admin-sessions', () => ({
  noteAdminSessionCountry: (): Promise<void> => Promise.resolve(),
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
    expect(auditLogin(token)).toBe(token);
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

  it('watches a login that opened admin mode, and records that admin mode started', async () => {
    auditLogin({
      uuid: 'user-1',
      session_id: 'session-1',
      name: 'Pia Muster',
      group_ids: [],
      admin_session_id: 'admin-1',
    });
    await until(
      () => mockRecordLogin.mock.calls.length > 0 && mockAdminModeEvent.mock.calls.length > 0,
    );
    expect(mockRecordLogin).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ isAdminPanelLogin: true }),
    );
    expect(mockAdminModeEvent).toHaveBeenCalledWith(
      'admin-mode-started',
      expect.objectContaining({ userId: 'user-1', appSessionId: 'session-1' }),
      {},
    );
  });
});
