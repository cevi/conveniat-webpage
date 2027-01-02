import type { TRPCLink } from '@trpc/client';
import { createTRPCClient, httpBatchLink, routerType } from '@trpc/client';
import { initTRPC, TRPCError } from '@trpc/server';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';

// shared, because every page of these tests loads its modules anew
const mockSignOut = jest.fn();
const mockFlushPersonalData = jest.fn();
const mockMarkPersonalDataFlushed = jest.fn();
const mockAssignLocation = jest.fn();
const mockIsSigningOut = jest.fn();
const mockReadPreference = jest.fn();
jest.mock('next-auth/react', () => ({ signOut: mockSignOut }));
jest.mock('@/lib/flush-personal-data', () => ({
  flushPersonalData: mockFlushPersonalData,
  markPersonalDataFlushed: mockMarkPersonalDataFlushed,
}));
jest.mock('@/lib/preferences', () => ({ readPreference: mockReadPreference }));
jest.mock('@/utils/assign-location', () => ({ assignLocation: mockAssignLocation }));
jest.mock('@/utils/sign-out-on-server', () => ({ isSigningOut: mockIsSigningOut }));

// A real tRPC server behind the real batch link, so a batch is answered with the status
// production answers it with. Without superjson, which Jest cannot load.
type FetchEsque = NonNullable<Parameters<typeof httpBatchLink>[0]['fetch']>;

const t = initTRPC.create();
const refuse = (code: TRPCError['code']): never => {
  throw new TRPCError({ code });
};
const router = t.router({
  programme: t.procedure.query(() => 'programme'),
  chats: t.procedure.query(() => refuse('UNAUTHORIZED')),
  contacts: t.procedure.query(() => refuse('UNAUTHORIZED')),
  material: t.procedure.query(() => refuse('FORBIDDEN')),
});

/** A page that was just loaded: whether a sign out is under way is kept in the module. */
const openPage = async (
  pathname: string,
): Promise<{
  client: ReturnType<typeof createTRPCClient<typeof router>>;
  statuses: number[];
  isLeaving: () => boolean;
}> => {
  Object.defineProperty(globalThis, 'location', {
    value: { pathname, search: '?tab=mine' },
    configurable: true,
  });
  jest.resetModules();
  const { expiredSessionLink, isLeavingExpiredSession } =
    await import('@/trpc/expired-session-link');
  const statuses: number[] = [];
  const answer = async (url: string, init?: RequestInit): Promise<Response> => {
    const response = await fetchRequestHandler({
      endpoint: '/api/trpc',
      req: new Request(url, init),
      router,
      createContext: () => ({}),
    });
    statuses.push(response.status);
    return response;
  };
  const client = createTRPCClient({
    router: routerType<typeof router>(),
    links: [
      expiredSessionLink as unknown as TRPCLink<typeof router>,
      httpBatchLink({
        url: 'http://localhost/api/trpc',
        fetch: answer as unknown as FetchEsque,
      }),
    ],
  });
  return { client, statuses, isLeaving: isLeavingExpiredSession };
};

describe('an expired session', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsSigningOut.mockReturnValue(false);
    // logged in until the cleanup forgets it
    mockReadPreference.mockReturnValue(true);
    mockFlushPersonalData.mockImplementation(() => mockReadPreference.mockReturnValue(false));
    mockSignOut.mockResolvedValue({});
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'location');
  });

  test('is noticed in a batch that also holds a call anybody may make', async () => {
    const { client, statuses } = await openPage('/app/dashboard');

    const [programme, chats] = await Promise.allSettled([
      client.programme.query(),
      client.chats.query(),
    ]);

    expect(statuses).toEqual([207]);
    expect(programme).toEqual({ status: 'fulfilled', value: 'programme' });
    expect(chats.status).toBe('rejected');
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockAssignLocation).toHaveBeenCalledWith(
      '/entrypoint?session=expired&redirectTo=%2Fapp%2Fdashboard%3Ftab%3Dmine',
    );
  });

  test('signs out once, however many calls are refused', async () => {
    const { client } = await openPage('/app/chat');

    await Promise.allSettled([client.chats.query(), client.contacts.query()]);
    await Promise.allSettled([client.chats.query()]);

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockAssignLocation).toHaveBeenCalledTimes(1);
  });

  test('keeps the unsent messages, which a logout drops', async () => {
    const expired = await openPage('/app/chat');
    await Promise.allSettled([expired.client.chats.query()]);
    expect(mockFlushPersonalData).toHaveBeenLastCalledWith({
      keepUnsentChatMessages: true,
      clearCachedPages: false,
    });

    mockIsSigningOut.mockReturnValue(true);
    mockReadPreference.mockReturnValue(true);
    const loggingOut = await openPage('/app/chat');
    await Promise.allSettled([loggingOut.client.chats.query()]);
    expect(mockFlushPersonalData).toHaveBeenLastCalledWith({
      keepUnsentChatMessages: false,
      clearCachedPages: true,
    });
  });

  test('is being left from the refusal on, and for as long as the page is open', async () => {
    const signOutAnswer = Promise.withResolvers<void>();
    const signOutStarted = Promise.withResolvers<void>();
    mockSignOut.mockImplementation(() => {
      signOutStarted.resolve();
      return signOutAnswer.promise;
    });
    const { client, isLeaving } = await openPage('/app/chat');
    expect(isLeaving()).toBe(false);

    const refused = Promise.allSettled([client.chats.query()]);
    await signOutStarted.promise;
    expect(isLeaving()).toBe(true);

    signOutAnswer.resolve();
    await refused;
    expect(isLeaving()).toBe(true);
  });

  test('is over on the entrypoint after the sign out, with what came in until then', async () => {
    const { client, isLeaving } = await openPage('/entrypoint');
    const wasLeaving: boolean[] = [];
    mockMarkPersonalDataFlushed.mockImplementation(() => wasLeaving.push(isLeaving()));

    await Promise.allSettled([client.chats.query()]);

    expect(wasLeaving).toEqual([true]);
    expect(isLeaving()).toBe(false);
  });

  test('leaves the page even when the sign out fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockSignOut.mockRejectedValue(new Error('offline'));
    const { client } = await openPage('/app/chat');

    await expect(client.chats.query()).rejects.toThrow('UNAUTHORIZED');

    expect(mockAssignLocation).toHaveBeenCalledWith(
      '/entrypoint?session=expired&redirectTo=%2Fapp%2Fchat%3Ftab%3Dmine',
    );
  });

  test('does not reload the entrypoint, and cleans up again once somebody logged in', async () => {
    const { client } = await openPage('/entrypoint');

    await Promise.allSettled([client.chats.query()]);
    mockReadPreference.mockReturnValue(true);
    await Promise.allSettled([client.chats.query()]);

    expect(mockAssignLocation).not.toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledTimes(2);
  });

  test('is not what a guest has, who stays on the page', async () => {
    mockReadPreference.mockReturnValue(false);
    const { client } = await openPage('/app/chat');

    await expect(client.chats.query()).rejects.toThrow('UNAUTHORIZED');

    expect(mockFlushPersonalData).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockAssignLocation).not.toHaveBeenCalled();
  });

  test('is not what a missing right means', async () => {
    const { client } = await openPage('/app/material');

    await expect(client.material.query()).rejects.toThrow('FORBIDDEN');

    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
