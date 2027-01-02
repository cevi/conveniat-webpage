/**
 * @jest-environment jsdom
 */

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

import { useVisitDayList } from '@/features/visit-day/hooks/use-visit-day-list';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';
import { FormProvider, useForm } from 'react-hook-form';

const dayWith = (free: number): object => ({
  date: '2027-07-28',
  capacity: 100,
  free,
  capacityWithoutLunch: 100,
  freeWithoutLunch: 100,
  freeExternal: null,
});

const Places: React.FC = () => <p>frei: {useVisitDayList()?.[0]?.free}</p>;

/** A form whose registration the server refuses, which the form shows without throwing. */
const Harness: React.FC = () => {
  const methods = useForm();
  return (
    <FormProvider {...methods}>
      <form onSubmit={(event) => void methods.handleSubmit(() => Promise.resolve())(event)}>
        <Places />
        <button type="submit">Anmelden</button>
      </form>
    </FormProvider>
  );
};

let free: number;
let testTrpc: TestTrpc;

/** Opens the form with a count of 3 the browser kept from a minute ago. */
const openWithKeptCount = (): void => {
  testTrpc.queryClient.setQueryData(
    testTrpc.trpc.visitDay.getVisitDayList.queryKey(),
    [dayWith(3)] as never,
    { updatedAt: Date.now() - 60_000 },
  );
  render(<Harness />, { wrapper: testTrpc.wrapper });
};

beforeEach(() => {
  free = 2;
  testTrpc = createTestTrpc({ 'visitDay.getVisitDayList': () => [dayWith(free)] });
});

afterEach(() => {
  focusManager.setFocused(undefined);
  testTrpc.queryClient.clear();
});

describe('the free places in the open Besuchstag form', () => {
  it('are asked for on opening, even where the browser kept a recent count', async () => {
    openWithKeptCount();
    expect(screen.getByText('frei: 3')).toBeTruthy();
    expect(await screen.findByText('frei: 2')).toBeTruthy();
  });

  it('are asked for again on coming back to the tab', async () => {
    openWithKeptCount();
    await screen.findByText('frei: 2');

    act(() => focusManager.setFocused(false));
    free = 1;
    act(() => focusManager.setFocused(true));

    expect(await screen.findByText('frei: 1')).toBeTruthy();
  });

  it('are asked for again once the form was sent, so a refusal and the choices agree', async () => {
    openWithKeptCount();
    await screen.findByText('frei: 2');

    free = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Anmelden' }));

    expect(await screen.findByText('frei: 0')).toBeTruthy();
    expect(testTrpc.calls).toHaveLength(2);
  });
});
