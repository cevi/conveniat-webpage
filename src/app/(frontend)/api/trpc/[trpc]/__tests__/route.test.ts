import { formatTRPCError, INVARIANT_CODES, invariantError } from '@/trpc/error-formatter';
import { EXPECTED_ERROR_CODES } from '@/trpc/middleware/tracing';
import { type AnyRouter, initTRPC, TRPCError } from '@trpc/server';

const mockLog = { debug: jest.fn(), warn: jest.fn(), error: jest.fn() };
jest.mock('@/utils/server-logger', () => ({ createLogger: (): typeof mockLog => mockLog }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://conveniat27.example' },
}));
jest.mock('@/utils/auth', () => ({ getCachedSession: jest.fn() }));
jest.mock('@/trpc/init', () => ({
  createTRPCContext: (): object => ({ user: { uuid: 'anna' } }),
}));
jest.mock('@/trpc/conditional-response', () => ({
  withEntityTag: (_request: Request, response: Response): Response => response,
}));

const t = initTRPC.create({ errorFormatter: formatTRPCError });
const inviteCreated = jest.fn();
const mockRouter: AnyRouter = t.router({
  // like a mutation without input, which a multipart body does not fail
  createInvite: t.procedure.mutation(() => {
    inviteCreated();
    return 'token';
  }),
  forged: t.procedure.mutation(() => {
    throw invariantError(
      'BAD_REQUEST',
      'An image message must name an image uploaded to this chat.',
    );
  }),
  missing: t.procedure.mutation(() => {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Chat not found.' });
  }),
  schedule: t.router({
    getScheduleEntries: t.procedure.query(() => []),
    getLeaderNotes: t.procedure.query(() => null),
    getLeaderNotesList: t.procedure.query(() => null),
  }),
  chat: t.router({
    onlinePing: t.procedure.mutation(() => {
      throw new Error('timeout exceeded when trying to connect');
    }),
  }),
  crash: t.procedure.mutation(() => {
    throw new Error('connect ECONNREFUSED 10.0.0.4:5432');
  }),
});
jest.mock('@/trpc/routers/_app', () => ({
  get appRouter(): AnyRouter {
    return mockRouter;
  },
}));

const call = async (path: string): Promise<void> => {
  const { POST } = await import('@/app/(frontend)/api/trpc/[trpc]/route');
  const response = await POST(
    new Request(`http://localhost/api/trpc/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }),
  );
  // the procedure ran and refused, rather than the request failing before it
  expect(response.status).toBeGreaterThanOrEqual(400);
  expect(mockLog.error).not.toHaveBeenCalledWith(
    'procedure failed',
    expect.objectContaining({ 'trpc.code': 'UNSUPPORTED_MEDIA_TYPE' }),
  );
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('the level a failed procedure is logged at', () => {
  it('is warn for a call our own client never makes', async () => {
    await call('forged');

    expect(mockLog.warn).toHaveBeenCalledWith(
      'procedure refused a call our client never makes',
      expect.objectContaining({
        'trpc.path': 'forged',
        'trpc.code': 'BAD_REQUEST',
        'user.id': 'anna',
      }),
    );
    expect(mockLog.debug).not.toHaveBeenCalled();
    expect(mockLog.error).not.toHaveBeenCalled();
  });

  it('stays debug for any other refusal', async () => {
    await call('missing');

    expect(mockLog.debug).toHaveBeenCalledWith(
      'procedure rejected',
      expect.objectContaining({ 'trpc.path': 'missing', 'trpc.code': 'NOT_FOUND' }),
    );
    expect(mockLog.warn).not.toHaveBeenCalled();
    expect(mockLog.error).not.toHaveBeenCalled();
  });

  it('stays error for a server fault', async () => {
    await call('crash');

    expect(mockLog.error).toHaveBeenCalledWith(
      'procedure failed',
      expect.objectContaining({ 'trpc.path': 'crash', 'trpc.code': 'INTERNAL_SERVER_ERROR' }),
    );
    expect(mockLog.warn).not.toHaveBeenCalled();
  });

  it('is debug for a server fault of the online ping, which every open chat repeats', async () => {
    await call('chat.onlinePing');

    expect(mockLog.debug).toHaveBeenCalledWith(
      'procedure failed',
      expect.objectContaining({
        'trpc.path': 'chat.onlinePing',
        'trpc.code': 'INTERNAL_SERVER_ERROR',
      }),
    );
    expect(mockLog.warn).not.toHaveBeenCalled();
    expect(mockLog.error).not.toHaveBeenCalled();
  });
});

const cacheControlOf = async (paths: string): Promise<string | null> => {
  const { GET } = await import('@/app/(frontend)/api/trpc/[trpc]/route');
  const response = await GET(
    new Request(`http://localhost/api/trpc/${paths}?batch=1&input=${encodeURIComponent('{}')}`),
  );
  expect(response.status).toBe(200);
  return response.headers.get('Cache-Control');
};

describe('what a phone may keep in its HTTP cache', () => {
  it.each([
    'schedule.getLeaderNotes',
    'schedule.getLeaderNotesList',
    'schedule.getScheduleEntries,schedule.getLeaderNotesList',
  ])('is nothing of %s', async (paths) => {
    await expect(cacheControlOf(paths)).resolves.toBe('no-store');
  });

  it('is the programme, which is the same for everybody', async () => {
    await expect(cacheControlOf('schedule.getScheduleEntries')).resolves.not.toBe('no-store');
  });
});

describe('the codes an invariant refusal may use', () => {
  it.each(INVARIANT_CODES)('keeps %s out of the error rate', (code) => {
    expect(EXPECTED_ERROR_CODES.has(code)).toBe(true);
  });
});

/** A POST of the mutation `createInvite`, from the page the headers name. */
const postInvite = async (headers: Record<string, string>, body: BodyInit): Promise<Response> => {
  const { POST } = await import('@/app/(frontend)/api/trpc/[trpc]/route');
  return POST(
    new Request('https://conveniat27.example/api/trpc/createInvite', {
      method: 'POST',
      headers,
      body,
    }),
  );
};

describe('a call from a page of another site', () => {
  it('runs no mutation for a multipart form of a sibling subdomain', async () => {
    const form = new FormData();
    form.set('x', '1');
    const response = await postInvite({ origin: 'https://other.conveniat27.example' }, form);
    expect(response.status).toBe(403);
    expect(inviteCreated).not.toHaveBeenCalled();
    expect(mockLog.warn).toHaveBeenCalledWith(
      'Refused a call from a page of another site',
      expect.objectContaining({
        'http.request.header.origin': 'https://other.conveniat27.example',
      }),
    );
  });

  it('runs the mutation for a page of this site', async () => {
    const response = await postInvite(
      { origin: 'https://conveniat27.example', 'content-type': 'application/json' },
      '{}',
    );
    expect(response.status).toBe(200);
    expect(inviteCreated).toHaveBeenCalledTimes(1);
  });

  it('answers a query from another site as before, which changes nothing', async () => {
    const { GET } = await import('@/app/(frontend)/api/trpc/[trpc]/route');
    const response = await GET(
      new Request('https://conveniat27.example/api/trpc/schedule.getScheduleEntries', {
        headers: { origin: 'https://other.example' },
      }),
    );
    expect(response.status).toBe(200);
  });
});
