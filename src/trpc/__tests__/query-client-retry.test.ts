/**
 * @jest-environment jsdom
 */

import { makeQueryClient } from '@/trpc/query-client';
import { testTrpcError } from '@/trpc/test-trpc';
import { QueryObserver } from '@tanstack/react-query';
import type { TRPC_ERROR_CODE_KEY } from '@trpc/server';

const MINUTE = 60 * 1000;
const KEY = ['chat', 'chatDetails'];

/** What a request without an answer fails with. */
const noAnswer = (): Error => new TypeError('Failed to fetch');

/** Opens a screen reading a query that always fails. Returns how often it asked. */
const openScreen = async (
  error: Error,
): Promise<{ requests: number; hasFailedAtOnce: boolean }> => {
  const request = jest.fn().mockRejectedValue(error);
  const observer = new QueryObserver(makeQueryClient(), { queryKey: KEY, queryFn: request });
  const unsubscribe = observer.subscribe(() => {});
  await jest.advanceTimersByTimeAsync(0);
  const hasFailedAtOnce = observer.getCurrentResult().isError;
  await jest.advanceTimersByTimeAsync(MINUTE);
  expect(observer.getCurrentResult().isError).toBe(true);
  unsubscribe();
  return { requests: request.mock.calls.length, hasFailedAtOnce };
};

describe('a query that fails', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test.each<TRPC_ERROR_CODE_KEY>([
    'BAD_REQUEST',
    'UNAUTHORIZED',
    'FORBIDDEN',
    'NOT_FOUND',
    'TOO_MANY_REQUESTS',
  ])('says so at once when the server refuses it with %s', async (code) => {
    expect(await openScreen(testTrpcError(code))).toEqual({ requests: 1, hasFailedAtOnce: true });
  });

  test.each([
    ['the server has a fault', testTrpcError('INTERNAL_SERVER_ERROR')],
    ['there is no answer', noAnswer()],
  ])('is asked for again when %s', async (_case, error) => {
    expect(await openScreen(error)).toEqual({ requests: 4, hasFailedAtOnce: false });
  });

  test('fails at once for the code that asked for it', async () => {
    const request = jest.fn().mockRejectedValue(noAnswer());
    const client = makeQueryClient();

    await expect(client.query({ queryKey: KEY, queryFn: request })).rejects.toThrow();
    await expect(
      client.infiniteQuery({
        queryKey: [...KEY, 'pages'],
        queryFn: request,
        initialPageParam: 0,
        getNextPageParam: () => 1,
      }),
    ).rejects.toThrow();

    expect(request).toHaveBeenCalledTimes(2);
  });

  test('is asked for again when that code wants it', async () => {
    const request = jest.fn().mockRejectedValueOnce(noAnswer()).mockResolvedValue('chat');
    const answer = makeQueryClient().query({ queryKey: KEY, queryFn: request, retry: 2 });
    await jest.advanceTimersByTimeAsync(MINUTE);

    await expect(answer).resolves.toBe('chat');
  });
});
