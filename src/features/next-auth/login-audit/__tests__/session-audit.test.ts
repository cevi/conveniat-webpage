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
jest.mock('next/headers', () => ({
  headers: (): Promise<Headers> => Promise.reject(new Error('outside a request')),
  cookies: (): Promise<never> => Promise.reject(new Error('outside a request')),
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

beforeEach(() => jest.clearAllMocks());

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
      expect.objectContaining({ userId: 'user-1', sessionId: 'session-1' }),
    );
  });
});
