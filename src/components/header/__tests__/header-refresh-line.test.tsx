/**
 * @jest-environment jsdom
 */

import { HeaderRefreshLine } from '@/components/header/header-refresh-line';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';

const KEY = ['schedule'];

const renderLine = (queryClient: QueryClient): (() => boolean) => {
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <HeaderRefreshLine />
    </QueryClientProvider>,
  );
  return () => container.querySelector('.bg-conveniat-green') !== null;
};

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Starts a refetch and returns what ends it. */
const refetch = async (queryClient: QueryClient): Promise<() => Promise<void>> => {
  const { promise: answered, resolve: answer } = Promise.withResolvers<string>();
  const done = queryClient.query({ queryKey: KEY, queryFn: () => answered, staleTime: 0 });
  await act(flush);
  return async (): Promise<void> => {
    answer('fresh');
    await done;
    // the query tells its observers in a task of its own
    await act(flush);
  };
};

describe('the line in the app header', () => {
  beforeAll(() => {
    // jsdom counts from its own start, which the data below has to be older or newer than
    Object.defineProperty(performance, 'timeOrigin', { value: Date.now(), configurable: true });
  });

  it('shows while data saved before this start is refreshed, and only once', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(KEY, 'saved', { updatedAt: Date.now() - 60 * 60 * 1000 });
    const isShown = renderLine(queryClient);
    expect(isShown()).toBe(false);

    const answerFirst = await refetch(queryClient);
    expect(isShown()).toBe(true);
    await answerFirst();
    expect(isShown()).toBe(false);

    // the next poll refreshes data of this start
    const answerSecond = await refetch(queryClient);
    expect(isShown()).toBe(false);
    await answerSecond();
  });

  it('leaves data that was never there to the skeletons', async () => {
    const queryClient = new QueryClient();
    const isShown = renderLine(queryClient);
    const answer = await refetch(queryClient);
    expect(isShown()).toBe(false);
    await answer();
  });
});
