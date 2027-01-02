/**
 * @jest-environment jsdom
 */

import { EinsatzzentraleMenuItem } from '@/components/menu/einsatzzentrale-menu-item';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { render, screen, waitFor } from '@testing-library/react';

let mockStatus: string;

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => mockStatus }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

/** renders the item with the server answering `answer` for what the user does with alerts */
const renderItem = (answer: unknown): TestTrpc => {
  const testTrpc = createTestTrpc({ 'admin.getAlertAccess': () => answer });
  render(<EinsatzzentraleMenuItem variant="drawer" text="Einsatzzentrale" />, {
    wrapper: testTrpc.wrapper,
  });
  return testTrpc;
};

/** waits until the answer of the server is in the cache, so the item has read it */
const waitForAnswer = async ({ trpc, queryClient }: TestTrpc): Promise<void> => {
  await waitFor(() =>
    expect(queryClient.getQueryData(trpc.admin.getAlertAccess.queryKey())).toBeDefined(),
  );
};

beforeEach(() => {
  mockStatus = 'authenticated';
});

describe('the Einsatzzentrale in the menu', () => {
  it('is hidden from somebody who neither reads nor handles alerts', async () => {
    const testTrpc = renderItem({ access: 'none' });
    await waitForAnswer(testTrpc);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each([
    ['the Einsatzzentrale', 'handle'],
    ['the LVZ and security', 'read'],
  ])('leads %s to the alerts', async (_who, access) => {
    renderItem({ access });
    expect(await screen.findByRole('link', { name: 'Einsatzzentrale' })).toHaveAttribute(
      'href',
      '/app/einsatzzentrale',
    );
  });

  it('does not ask for a guest, whose request would sign the app out', () => {
    mockStatus = 'unauthenticated';
    const { calls } = renderItem({ access: 'handle' });
    expect(calls).toEqual([]);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('reads a cached answer of another shape as no access', async () => {
    const testTrpc = renderItem({ access: true });
    await waitForAnswer(testTrpc);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
