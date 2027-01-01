'use client';

import { environmentVariables } from '@/config/environment-variables';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { withKeyvalStore } from '@/lib/idb-keyval-store';
import { followOnlineStatus } from '@/trpc/follow-online-status';
import { makeQueryClient } from '@/trpc/query-client';
import {
  deserializePersistedClient,
  PERSISTED_QUERY_CACHE_MAX_AGE,
  PERSISTER_THROTTLE_MS,
  serializePersistedClient,
  shouldPersistMutation,
  shouldPersistQuery,
} from '@/trpc/query-persistence';
import type { AppRouter } from '@/trpc/routers/_app';
import { isSigningOut } from '@/utils/sign-out-on-server';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { QueryClient } from '@tanstack/react-query';
import { QueryClientContext } from '@tanstack/react-query';
import type { Persister } from '@tanstack/react-query-persist-client';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import type { TRPCClientErrorLike } from '@trpc/client';
import { createTRPCClient, httpBatchLink, routerType } from '@trpc/client';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { TRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import { signOut } from 'next-auth/react';
import React, { useState } from 'react';
import superjson from 'superjson';

/** `/entrypoint` is excluded from the i18n rewrites, so it never carries a locale prefix. */
const ENTRYPOINT_PATH = '/entrypoint';

/**
 * Guards against running the sign out more than once: a batched request can
 * produce several concurrent 401s, and `/entrypoint` itself talks to tRPC while
 * syncing offline content - without this, an unauthenticated call from there
 * would reload the page in a loop.
 */
let isHandlingUnauthenticated = false;

/**
 * Custom fetch function that handles 401 Unauthorized responses.
 * When a 401 is received, it clears auth cookies via signOut and redirects to /entrypoint.
 */
const fetchWithAuthRedirect: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);

  if (response.status === 401 && !isHandlingUnauthenticated) {
    isHandlingUnauthenticated = true;
    // During a logout this 401 can come before the logout's own cleanup, which the redirect
    // below cuts off, so it has to drop everything a logout drops.
    const isLogout = isSigningOut();
    flushPersonalData({ keepUnsentChatMessages: !isLogout, clearCachedPages: isLogout });
    try {
      await signOut({ redirect: false });
    } catch (error) {
      console.error('[TRPC] Sign out failed during 401 handling:', error);
    } finally {
      if (globalThis.location.pathname === ENTRYPOINT_PATH) {
        // already there - allow a later 401 to retry the cleanup
        isHandlingUnauthenticated = false;
      } else {
        globalThis.location.href = ENTRYPOINT_PATH;
      }
    }
    // Return the response anyway to prevent further processing
    return response;
  }

  return response;
};

const {
  TRPCProvider: TRPCContextProvider,
  useTRPC,
  useTRPCClient,
} = createTRPCContext<AppRouter>();

export { useTRPC, useTRPCClient };

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
/** The error a query or mutation of the app's router fails with. */
export type TrpcError = TRPCClientErrorLike<AppRouter>;

const getUrl = (): string => {
  const base = ((): string => {
    if (typeof globalThis !== 'undefined') return '';
    if (environmentVariables.NEXT_PUBLIC_APP_HOST_URL !== '')
      return environmentVariables.NEXT_PUBLIC_APP_HOST_URL;
    return 'http://localhost:3000';
  })();
  return `${base}/api/trpc`;
};

/**
 * Ceiling for a batched query URL, in characters.
 *
 * `httpBatchLink` defaults to `Infinity`: however many queries happen to resolve in the same tick
 * all go out as one GET, and the URL grows without bound. Nothing in the deployment tolerates
 * that. Requests reach the app through Traefik and then a per-stack nginx, and nginx is the
 * tightest hop by a wide margin — neither `client_header_buffer_size` nor
 * `large_client_header_buffers` is set in `nginx/nginx.conf`, so its defaults apply and the
 * request line has to fit a single 8k buffer. Past that nginx answers `414 Request-URI Too Large`
 * and the whole batch fails, taking every unrelated query that shared the tick with it. (Traefik
 * allows ~1 MiB via Go's `MaxHeaderBytes` default and Node allows 16 KB, so neither is reached.)
 *
 * 6000 sits ~2100 characters below the 8179 that survives `GET ` + ` HTTP/1.1`. The headroom
 * matters in the other direction too: a batch is split until each part fits, but a *single*
 * operation that cannot fit throws instead, and `schedule.getCourseStatuses` legitimately carries
 * 40 ids in one input. This has to stay comfortably above that, so lower it with care.
 *
 * Only GET batches are measured; mutations carry their input in a POST body and are unaffected.
 */
const MAX_BATCH_URL_LENGTH = 6000;

const createHttpBatchLink = (): ReturnType<typeof httpBatchLink> => {
  return httpBatchLink({
    url: getUrl(),
    transformer: superjson,
    maxURLLength: MAX_BATCH_URL_LENGTH,
    fetch: fetchWithAuthRedirect as unknown as NonNullable<
      Parameters<typeof httpBatchLink>[0]['fetch']
    >,
  });
};

/**
 * Setup static persister which falls back to no-op on Server Side Rendering.
 * This guarantees consistent component mounting during hydration and prevents warnings.
 */
const indexedDBStorage = {
  getItem: async (key: string): Promise<string | null> => {
    let value: string | undefined;
    await withKeyvalStore('readonly', (store) => {
      const request = store.get(key);
      request.onsuccess = (): void => {
        value = request.result as string | undefined;
      };
    });
    return value ?? null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    await withKeyvalStore('readwrite', (store) => {
      store.put(value, key);
    });
  },
  removeItem: async (key: string): Promise<void> => {
    await withKeyvalStore('readwrite', (store) => {
      store.delete(key);
    });
  },
};

const persister: Persister =
  // eslint-disable-next-line unicorn/prefer-global-this
  typeof window === 'undefined'
    ? {
        persistClient: (): Promise<void> => Promise.resolve(),
        restoreClient: (): Promise<undefined> => Promise.resolve() as Promise<undefined>,
        removeClient: (): Promise<void> => Promise.resolve(),
      }
    : createAsyncStoragePersister({
        storage: indexedDBStorage,
        throttleTime: PERSISTER_THROTTLE_MS,
        serialize: serializePersistedClient,
        deserialize: deserializePersistedClient,
        key: 'conveniat-query-cache-idb',
      });

const persistOptions = {
  persister,
  maxAge: PERSISTED_QUERY_CACHE_MAX_AGE,
  dehydrateOptions: {
    shouldDehydrateQuery: shouldPersistQuery,
    shouldDehydrateMutation: shouldPersistMutation,
  },
};

// the browser only; the server renders this provider too
if (typeof document !== 'undefined') followOnlineStatus();

export const TRPCProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  // Use React state initializers
  // eslint-disable-next-line react-naming-convention/use-state
  const [queryClient] = useState(() => makeQueryClient());
  // eslint-disable-next-line react-naming-convention/use-state
  const [trpcClient] = useState(() =>
    createTRPCClient({
      router: routerType<AppRouter>(),
      links: [createHttpBatchLink()],
    }),
  );

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <TRPCContextProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCContextProvider>
    </PersistQueryClientProvider>
  );
};

/**
 * What code outside a component needs to read and write the tRPC queries: the typed option and
 * key builders, and the client that holds the cache.
 */
export interface TrpcQueries {
  trpc: TRPCOptionsProxy<AppRouter>;
  queryClient: QueryClient;
}

/**
 * Returns the tRPC queries, or undefined when rendered outside {@link TRPCProvider}.
 *
 * `useTRPC` throws without its provider. TRPCProvider renders PersistQueryClientProvider, so a
 * QueryClient in scope means the tRPC provider is too.
 */
export function useOptionalTrpcQueries(): TrpcQueries | undefined {
  const queryClient = React.useContext(QueryClientContext);
  // Whether the provider is there never changes for a mounted component, so the hooks keep their
  // order. `useTRPC` throws outside its provider, and the service worker manager renders in both.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const trpc = queryClient === undefined ? undefined : useTRPC();
  return React.useMemo(
    () => (queryClient === undefined || trpc === undefined ? undefined : { trpc, queryClient }),
    [queryClient, trpc],
  );
}
